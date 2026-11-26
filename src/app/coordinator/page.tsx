"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ReferenceData } from "../../db/reference-data.ts";
import { referenceDataSchema, requestListResponseSchema, type StoredRequest } from "../../lib/contracts.ts";
import { ApiFailure, requestJson } from "../../lib/client-api.ts";
import { areaDisplayName } from "../../lib/area-label.ts";

export default function Coordinator() {
  const [data, setData] = useState<{ requests: StoredRequest[]; reference: ReferenceData } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    return Promise.all([
      requestJson("/api/requests", requestListResponseSchema),
      requestJson("/api/reference", referenceDataSchema),
    ]).then(([requests, reference]) => {
      setData({ requests: requests.requests, reference });
      setError("");
    }, (error: unknown) => {
      if (!(error instanceof ApiFailure)) throw error;
      setError(error.message);
    });
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <main>
      <p className="eyebrow">Demo only / Unauthenticated / Synthetic data only</p>
      <h1>Facilities requests</h1>
      <p>Read-only requests, newest first. Reporter details are not verified identity.</p>
      {error && <div role="alert" className="card"><p>{error}</p><button type="button" onClick={() => void load()}>Retry loading requests</button></div>}
      {!data && !error && <p role="status">Loading requests...</p>}
      {data && !data.requests.length && <p className="card">No requests have been submitted.</p>}
      {data && (
        <ul className="request-list">
          {data.requests.map((request) => {
            const area = data.reference.areas.find((area) => area.id === request.areaId);
            const building = data.reference.buildings.find((building) => building.id === area?.buildingId);
            const category = data.reference.categories.find((category) => category.id === request.categoryId);
            return (
              <li className="card" key={request.id}>
                <h2><Link href={`/coordinator/${request.displayId}`}>{request.displayId}</Link></h2>
                <p><time dateTime={request.createdAt}>{new Date(request.createdAt).toLocaleString()}</time></p>
                <p>{building?.name} / {area && building && areaDisplayName(area.name, building.name)} · {category?.name}</p>
                <p className="description-excerpt">{request.description.slice(0, 160)}{request.description.length > 160 ? "..." : ""}</p>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
