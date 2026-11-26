"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import type { ReferenceData } from "../../../db/reference-data.ts";
import { referenceDataSchema, savedRequestResponseSchema, type StoredRequest } from "../../../lib/contracts.ts";
import { ApiFailure, requestJson } from "../../../lib/client-api.ts";
import { areaDisplayName } from "../../../lib/area-label.ts";

export default function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<{ request: StoredRequest; reference: ReferenceData } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    return Promise.all([
      requestJson(`/api/requests/${encodeURIComponent(id)}`, savedRequestResponseSchema),
      requestJson("/api/reference", referenceDataSchema),
    ]).then(([request, reference]) => {
      setData({ request: request.request, reference });
      setError("");
    }, (error: unknown) => {
      if (!(error instanceof ApiFailure)) throw error;
      setError(error.code === "NOT_FOUND" ? "Request not found." : error.message);
    });
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const area = data?.reference.areas.find((area) => area.id === data.request.areaId);
  const building = data?.reference.buildings.find((building) => building.id === area?.buildingId);
  const category = data?.reference.categories.find((category) => category.id === data.request.categoryId);
  const asset = data?.reference.assets.find((asset) => asset.id === data.request.assetId);

  return (
    <main>
      <p className="eyebrow">Demo only / Unauthenticated / Read-only</p>
      <h1>Request {data?.request.displayId ?? id}</h1>
      <p><Link href="/coordinator">Back to all requests</Link></p>
      {error && <div className="card" role="alert"><p>{error}</p><button type="button" onClick={() => void load()}>Retry loading request</button></div>}
      {!data && !error && <p role="status">Loading request...</p>}
      {data && (
        <section className="card" aria-label="Saved request details">
          <dl>
            <dt>Identifier</dt><dd>{data.request.displayId}</dd>
            <dt>Submitted</dt><dd><time dateTime={data.request.createdAt}>{new Date(data.request.createdAt).toLocaleString()}</time></dd>
            <dt>Description</dt><dd>{data.request.description}</dd>
            <dt>Area</dt><dd>{building?.name} / {area && building && areaDisplayName(area.name, building.name)}</dd>
            <dt>Landmark</dt><dd>{data.request.landmark || "Not provided"}</dd>
            <dt>Category</dt><dd>{category?.name}</dd>
            <dt>Asset</dt><dd>{asset?.name ?? "Not provided"}</dd>
            <dt>Reporter name (employee-provided)</dt><dd>{data.request.reporterName}</dd>
            <dt>Company email (not verified)</dt><dd>{data.request.reporterEmail}</dd>
          </dl>
        </section>
      )}
    </main>
  );
}
