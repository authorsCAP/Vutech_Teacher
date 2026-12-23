import { getDatabaseStatus } from "../../lib/vutechDb.js";

export async function GET() {
  const result = await getDatabaseStatus();
  return Response.json(result.body, { status: result.status });
}
