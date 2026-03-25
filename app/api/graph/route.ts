import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { getGraphData, isDatabaseEmpty } from "@/lib/graph";

export const dynamic = "force-dynamic";

const getCachedGraph = unstable_cache(
  async (focus: string | null) => getGraphData(focus || undefined),
  ["o2c-graph-v1"],
  { revalidate: 60 }
);

export async function GET(request: NextRequest) {
  try {
    if (isDatabaseEmpty()) {
      return NextResponse.json(
        { nodes: [], links: [], empty: true, message: "Please run npm run seed first" },
        { status: 200 }
      );
    }
    const raw = request.nextUrl.searchParams.get("focus");
    const focus = raw && raw.trim() ? raw.trim() : null;
    const data = await getCachedGraph(focus);
    return NextResponse.json({ ...data, empty: false });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to load graph", nodes: [], links: [], empty: true },
      { status: 500 }
    );
  }
}
