import { NextRequest, NextResponse } from "next/server";
import { replaceAlumniRagIndex } from "@/lib/alumni-hub";

export async function POST(request: NextRequest) {
  const indexToken = process.env.ALUMNIHUB_INDEX_TOKEN;
  if (!indexToken) {
    return NextResponse.json(
      { error: "ALUMNIHUB_INDEX_TOKEN is not configured." },
      { status: 503 },
    );
  }

  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${indexToken}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!Array.isArray(body.documents)) {
      return NextResponse.json(
        { error: "Request must contain a documents array." },
        { status: 400 },
      );
    }

    const count = replaceAlumniRagIndex(body.documents);
    return NextResponse.json({
      indexed: count,
      message: "AlumniHub RAG index replaced.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to index documents.",
      },
      { status: 400 },
    );
  }
}
