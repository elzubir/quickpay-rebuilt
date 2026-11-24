export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA || "").trim();
  const deploymentId = (process.env.VERCEL_DEPLOYMENT_ID || "").trim();

  return Response.json(
    { commitSha, deploymentId },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Vercel-CDN-Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}
