import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getBusinessContext, hasBusinessPermission } from "@/lib/business-auth";

export const runtime = "nodejs";

function clean(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}
function money(value: unknown) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}
async function audit(context: Extract<Awaited<ReturnType<typeof getBusinessContext>>, { ok: true }>, action: string, targetType: string, targetId: string | null, details: Record<string, unknown> = {}) {
  const { error } = await context.db.from("business_audit_logs").insert({
    business_id: context.business.id, actor_user_id: context.user.id,
    action, target_type: targetType, target_id: targetId, details
  });
  if (error) throw error;
}

export async function GET(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;

  const canViewProducts = hasBusinessPermission(context, "products.view");
  const canViewLinks = hasBusinessPermission(context, "links.view");
  const canViewInvoices = hasBusinessPermission(context, "invoices.view");
  const canViewSensitiveCustomerData = hasBusinessPermission(context, "customers.view_sensitive");
  const canViewLocations = hasBusinessPermission(context, "locations.view");
  const canViewActivity = hasBusinessPermission(context, "activity.view");
  const canViewCustomers = hasBusinessPermission(context, "customers.view") &&
    hasBusinessPermission(context, "customers.view_sensitive");

  if (![canViewProducts, canViewLinks, canViewInvoices, canViewLocations, canViewActivity, canViewCustomers].some(Boolean)) {
    return NextResponse.json({ error: "You do not have permission to view business operations." }, { status: 403 });
  }

  const empty = () => Promise.resolve({ data: [] as never[], error: null });
  const [products, links, invoices, locations, activity, customers] = await Promise.all([
    canViewProducts
      ? context.db.from("business_products").select("id,name,description,category,sku,price_pence,currency,tax_behavior,track_inventory,stock_quantity,active,created_at,updated_at").eq("business_id", context.business.id).order("created_at", { ascending: false }).limit(250)
      : empty(),
    canViewLinks
      ? context.db.from("business_payment_links").select("id,title,description,amount_mode,amount_pence,minimum_amount_pence,maximum_amount_pence,currency,public_token,allow_tips,expires_at,active,created_at").eq("business_id", context.business.id).order("created_at", { ascending: false }).limit(250)
      : empty(),
    canViewInvoices
      ? context.db.from("business_invoices").select("id,invoice_number,customer_name,customer_email,description,subtotal_pence,tax_amount_pence,total_amount_pence,currency,status,due_date,created_at,issued_at,paid_at").eq("business_id", context.business.id).order("created_at", { ascending: false }).limit(250)
      : empty(),
    canViewLocations
      ? context.db.from("business_locations").select("id,name,address_line_1,address_line_2,city,postcode,country_code,phone,email,timezone,opening_hours,is_default,active,created_at").eq("business_id", context.business.id).order("is_default", { ascending: false }).order("created_at", { ascending: true })
      : empty(),
    canViewActivity
      ? context.db.from("business_audit_logs").select("id,action,target_type,target_id,details,created_at").eq("business_id", context.business.id).order("created_at", { ascending: false }).limit(30)
      : empty(),
    canViewCustomers
      ? context.db.rpc("quickpay_business_customer_summary", { p_business_id: context.business.id })
      : empty()
  ]);

  const error = products.error || links.error || invoices.error || locations.error || activity.error || customers.error;
  if (error) {
    console.error("business_operations_load_error", error.message);
    return NextResponse.json({ error: "Unable to load the business tools. Check that the latest operations migration has been applied." }, { status: 500 });
  }

  return NextResponse.json({
    products: canViewProducts ? products.data || [] : [],
    paymentLinks: canViewLinks ? links.data || [] : [],
    invoices: canViewInvoices
      ? (invoices.data || []).map(invoice => ({
          ...invoice,
          customer_email: canViewSensitiveCustomerData ? invoice.customer_email : null
        }))
      : [],
    locations: canViewLocations ? locations.data || [] : [],
    activity: canViewActivity ? activity.data || [] : [],
    customers: canViewCustomers ? customers.data || [] : []
  });
}

export async function POST(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  try {
    const body = await request.json() as Record<string, unknown>;
    const type = clean(body.type, 30);
    const permission = type === "product" ? "products.manage"
      : type === "payment_link" ? "links.manage"
      : type === "invoice" ? "invoices.manage"
      : type === "location" ? "locations.manage"
      : null;
    if (!permission) return NextResponse.json({ error: "Choose a valid business resource type." }, { status: 400 });
    if (!hasBusinessPermission(context, permission)) {
      return NextResponse.json({ error: "You do not have permission to manage this resource." }, { status: 403 });
    }
    if (type === "product") {
      const name = clean(body.name, 160);
      const pricePence = money(body.pricePence);
      if (name.length < 2 || pricePence === null) return NextResponse.json({ error: "Enter a product name and a valid price in pence." }, { status: 400 });
      const sku = clean(body.sku, 60);
      const payload = {
        business_id: context.business.id, name, price_pence: pricePence,
        description: clean(body.description, 500) || null,
        category: clean(body.category, 80) || null,
        sku: sku || null,
        tax_behavior: ["business_default","inclusive","exclusive","no_tax"].includes(String(body.taxBehavior)) ? body.taxBehavior : "business_default",
        track_inventory: body.trackInventory === true,
        stock_quantity: body.trackInventory === true && Number.isInteger(Number(body.stockQuantity)) && Number(body.stockQuantity) >= 0 ? Number(body.stockQuantity) : null
      };
      const { data, error } = await context.db.from("business_products").insert(payload).select("*").single();
      if (error) throw error;
      await audit(context, "product.created", "product", data.id, { name });
      return NextResponse.json({ product: data }, { status: 201 });
    }
    if (type === "payment_link") {
      const title = clean(body.title, 160);
      const amountMode = body.amountMode === "customer_choice" ? "customer_choice" : "fixed";
      const amountPence = amountMode === "fixed" ? money(body.amountPence) : null;
      const minimum = amountMode === "customer_choice" && body.minimumAmountPence !== "" && body.minimumAmountPence != null ? money(body.minimumAmountPence) : null;
      const maximum = amountMode === "customer_choice" && body.maximumAmountPence !== "" && body.maximumAmountPence != null ? money(body.maximumAmountPence) : null;
      const expiresAt = clean(body.expiresAt, 40) || null;
      const expiryDate = expiresAt ? new Date(expiresAt) : null;
      if (
        title.length < 2 ||
        (amountMode === "fixed" && (!amountPence || amountPence < 50 || amountPence > 1_000_000)) ||
        (minimum !== null && (minimum < 50 || minimum > 1_000_000)) ||
        (maximum !== null && (maximum < 50 || maximum > 1_000_000)) ||
        (minimum !== null && maximum !== null && minimum > maximum) ||
        (expiresAt && (!expiryDate || Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()))
      ) {
        return NextResponse.json({
          error: "Enter a valid title and amount range. Payments must be between £0.50 and £10,000, and expiry must be a future date."
        }, { status: 400 });
      }
      const { data, error } = await context.db.from("business_payment_links").insert({
        business_id: context.business.id, created_by: context.user.id, title,
        description: clean(body.description, 500) || null,
        amount_mode: amountMode, amount_pence: amountPence,
        minimum_amount_pence: minimum, maximum_amount_pence: maximum,
        public_token: randomBytes(32).toString("hex"), allow_tips: body.allowTips === true,
        expires_at: expiresAt
      }).select("id,title,description,amount_mode,amount_pence,minimum_amount_pence,maximum_amount_pence,currency,public_token,allow_tips,expires_at,active,created_at").single();
      if (error) throw error;
      await audit(context, "payment_link.created", "payment_link", data.id, { title });
      return NextResponse.json({ paymentLink: data }, { status: 201 });
    }
    if (type === "invoice") {
      const customerName = clean(body.customerName, 160);
      const email = clean(body.customerEmail, 254).toLowerCase();
      const subtotal = money(body.subtotalPence);
      const tax = money(body.taxPence);
      const total = money(body.totalPence);
      if (customerName.length < 2 || subtotal === null || tax === null || total === null || total !== subtotal + tax || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return NextResponse.json({ error: "Enter valid customer details and invoice amounts." }, { status: 400 });
      }
      const invoiceNumber = `QP-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
      const { data, error } = await context.db.from("business_invoices").insert({
        business_id: context.business.id, invoice_number: invoiceNumber,
        customer_name: customerName, customer_email: email || null,
        description: clean(body.description, 500) || null,
        subtotal_pence: subtotal, tax_amount_pence: tax, total_amount_pence: total,
        due_date: clean(body.dueDate, 10) || null, status: "draft"
      }).select("*").single();
      if (error) throw error;
      await audit(context, "invoice.draft_created", "invoice", data.id, { invoiceNumber });
      return NextResponse.json({ invoice: data }, { status: 201 });
    }
    if (type === "location") {
      const name = clean(body.name, 100);
      if (name.length < 2) return NextResponse.json({ error: "Enter a location name." }, { status: 400 });
      const { data, error } = await context.db.from("business_locations").insert({
        business_id: context.business.id, name,
        address_line_1: clean(body.addressLine1, 160) || null,
        address_line_2: clean(body.addressLine2, 160) || null,
        city: clean(body.city, 100) || null,
        postcode: clean(body.postcode, 24) || null,
        phone: clean(body.phone, 40) || null,
        email: clean(body.email, 254).toLowerCase() || null,
        country_code: "GB", timezone: "Europe/London", is_default: false, active: true
      }).select("*").single();
      if (error) throw error;
      await audit(context, "location.created", "location", data.id, { name });
      return NextResponse.json({ location: data }, { status: 201 });
    }
    return NextResponse.json({ error: "Choose a valid business resource type." }, { status: 400 });
  } catch (error) {
    console.error("business_operation_create_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "The item could not be created. Check the details and try again." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  try {
    const body = await request.json() as { type?: unknown; id?: unknown; active?: unknown; makeDefault?: unknown; fields?: Record<string, unknown> };
    const type = clean(body.type, 30);
    const id = clean(body.id, 80);
    const permission = type === "product" ? "products.manage"
      : type === "payment_link" ? "links.manage"
      : type === "location" ? "locations.manage"
      : null;
    if (!permission) return NextResponse.json({ error: "Choose a supported business resource." }, { status: 400 });
    if (!hasBusinessPermission(context, permission)) {
      return NextResponse.json({ error: "You do not have permission to update this resource." }, { status: 403 });
    }
    if (!id) return NextResponse.json({ error: "Choose an item to update." }, { status: 400 });
    const now = new Date().toISOString();
    if (type === "product" && typeof body.active === "boolean") {
      const { data, error } = await context.db.from("business_products").update({ active: body.active, updated_at: now }).eq("id", id).eq("business_id", context.business.id).select("id").maybeSingle();
      if (error || !data) throw error || new Error("Product not found.");
      await audit(context, body.active ? "product.activated" : "product.paused", "product", id);
    } else if (type === "payment_link" && typeof body.active === "boolean") {
      const { data, error } = await context.db.from("business_payment_links").update({ active: body.active, updated_at: now }).eq("id", id).eq("business_id", context.business.id).select("id").maybeSingle();
      if (error || !data) throw error || new Error("Payment link not found.");
      await audit(context, body.active ? "payment_link.activated" : "payment_link.paused", "payment_link", id);
    } else if (type === "location" && (typeof body.active === "boolean" || body.makeDefault === true)) {
      if (body.makeDefault === true) {
        if (body.active === false) return NextResponse.json({ error: "A default location must remain active." }, { status: 400 });
        const { error } = await context.db.rpc("quickpay_set_default_business_location", {
          p_business_id: context.business.id,
          p_location_id: id,
          p_actor_user_id: context.user.id
        });
        if (error) throw error;
      } else if (typeof body.active === "boolean") {
        const { data: location, error: lookupError } = await context.db.from("business_locations")
          .select("id,is_default").eq("id", id).eq("business_id", context.business.id).maybeSingle();
        if (lookupError) throw lookupError;
        if (!location) throw new Error("Location not found.");
        if (body.active === false && location.is_default) {
          return NextResponse.json({ error: "Choose another default location before pausing this one." }, { status: 409 });
        }
        const { data, error } = await context.db.from("business_locations")
          .update({ active: body.active, updated_at: now })
          .eq("id", id).eq("business_id", context.business.id).select("id").maybeSingle();
        if (error || !data) throw error || new Error("Location not found.");
        await audit(context, body.active ? "location.activated" : "location.paused", "location", id);
      }
    } else if (type === "location" && body.fields && typeof body.fields === "object" && !Array.isArray(body.fields)) {
      const fields = body.fields;
      const updates: Record<string, unknown> = {};
      const textFields: Array<[string, string, number]> = [
        ["name", "name", 100],
        ["addressLine1", "address_line_1", 160],
        ["addressLine2", "address_line_2", 160],
        ["city", "city", 100],
        ["postcode", "postcode", 24],
        ["phone", "phone", 40],
        ["email", "email", 254]
      ];
      for (const [inputKey, column, max] of textFields) {
        if (Object.prototype.hasOwnProperty.call(fields, inputKey)) {
          const value = clean(fields[inputKey], max);
          if (inputKey === "name" && value.length < 2) {
            return NextResponse.json({ error: "Location name must contain at least two characters." }, { status: 400 });
          }
          if (inputKey === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            return NextResponse.json({ error: "Enter a valid location email address." }, { status: 400 });
          }
          updates[column] = value || null;
        }
      }
      if (Object.prototype.hasOwnProperty.call(fields, "timezone")) {
        const timezone = clean(fields.timezone, 80);
        try {
          new Intl.DateTimeFormat("en-GB", { timeZone: timezone }).format(new Date());
          updates.timezone = timezone;
        } catch {
          return NextResponse.json({ error: "Enter a valid time zone, such as Europe/London." }, { status: 400 });
        }
      }
      if (Object.prototype.hasOwnProperty.call(fields, "openingHours")) {
        const hours = fields.openingHours;
        if (!hours || typeof hours !== "object" || Array.isArray(hours)) {
          return NextResponse.json({ error: "Opening hours must be a day-by-day JSON object." }, { status: 400 });
        }
        const validDays = new Set(["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]);
        const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
        const normalized: Record<string, unknown> = {};
        for (const [day, value] of Object.entries(hours as Record<string, unknown>)) {
          if (!validDays.has(day) || !value || typeof value !== "object" || Array.isArray(value)) {
            return NextResponse.json({ error: "Opening hours contain an invalid day or format." }, { status: 400 });
          }
          const entry = value as Record<string, unknown>;
          if (entry.closed === true) {
            normalized[day] = { closed: true };
            continue;
          }
          const open = clean(entry.open, 5);
          const close = clean(entry.close, 5);
          if (!timePattern.test(open) || !timePattern.test(close) || open >= close) {
            return NextResponse.json({ error: "Each open day needs valid opening and closing times." }, { status: 400 });
          }
          normalized[day] = { open, close, closed: false };
        }
        updates.opening_hours = normalized;
      }
      if (!Object.keys(updates).length) return NextResponse.json({ error: "There are no location details to update." }, { status: 400 });
      updates.updated_at = now;
      const { data, error } = await context.db.from("business_locations").update(updates)
        .eq("id", id).eq("business_id", context.business.id).select("id").maybeSingle();
      if (error || !data) throw error || new Error("Location not found.");
      await audit(context, "location.updated", "location", id, { changedFields: Object.keys(updates).filter(key => key !== "updated_at") });
    } else {
      return NextResponse.json({ error: "Unsupported business resource update." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("business_operation_update_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "The item could not be updated." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const context = await getBusinessContext(request);
  if (!context.ok) return context.error;
  try {
    const url = new URL(request.url);
    const type = clean(url.searchParams.get("type"), 30);
    const id = clean(url.searchParams.get("id"), 80);
    const permission = type === "product" ? "products.manage"
      : type === "payment_link" ? "links.manage"
      : type === "invoice" ? "invoices.manage"
      : null;
    if (!permission) return NextResponse.json({ error: "This resource cannot be removed here." }, { status: 400 });
    if (!hasBusinessPermission(context, permission)) {
      return NextResponse.json({ error: "You do not have permission to remove this resource." }, { status: 403 });
    }
    if (!id) return NextResponse.json({ error: "Choose an item to remove." }, { status: 400 });
    let result;
    if (type === "product") result = await context.db.from("business_products").delete().eq("id", id).eq("business_id", context.business.id);
    else if (type === "payment_link") {
      const { count, error: checkoutLookupError } = await context.db.from("business_payment_checkouts")
        .select("id", { count: "exact", head: true })
        .eq("business_id", context.business.id)
        .eq("payment_link_id", id);
      if (checkoutLookupError) throw checkoutLookupError;
      if ((count || 0) > 0) {
        return NextResponse.json({ error: "This payment link has checkout history. Pause it instead so its payment records and customer status links remain intact." }, { status: 409 });
      }
      result = await context.db.from("business_payment_links").delete().eq("id", id).eq("business_id", context.business.id);
    }
    else if (type === "invoice") result = await context.db.from("business_invoices").delete().eq("id", id).eq("business_id", context.business.id).eq("status", "draft");
    else return NextResponse.json({ error: "Only products, payment links and draft invoices can be removed." }, { status: 400 });
    if (result.error) throw result.error;
    await audit(context, `${type}.deleted`, type, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("business_operation_delete_error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "The item could not be removed." }, { status: 500 });
  }
}
