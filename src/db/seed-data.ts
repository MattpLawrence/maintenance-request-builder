import { sql } from "drizzle-orm";
import type { AppDatabase } from "./connection.ts";
import * as schema from "./schema.ts";

export const siteName = "WorkOrder Express Demo Plant";
export const buildings = ["a", "b", "c", "d"].map((letter) => ({
  id: `bldg-${letter}`,
  name: `Building ${letter.toUpperCase()}`,
}));

export const areas = buildings.flatMap((building, index) => {
  const commonSpace = index < 2
    ? { key: "break-room", name: "Break room" }
    : index === 2
      ? { key: "cafeteria", name: "Cafeteria" }
      : { key: "locker-room", name: "Locker room" };
  return [
    { key: "main", name: building.name },
    { key: "restroom", name: "Restroom" },
    commonSpace,
    { key: "utility-room", name: "Utility room" },
    { key: "loading-bay", name: "Loading bay" },
  ].map(({ key, name }) => ({
    id: `area-${building.id.slice(5)}-${key}`,
    buildingId: building.id,
    name,
    aliases: key === "main" ? [building.name, `Build ${building.id.slice(5).toUpperCase()}`, `Bldg ${building.id.slice(5).toUpperCase()}`] : [
      `${building.name} ${name.toLowerCase()}`,
      `${name.toLowerCase()} in ${building.name}`,
      ...(key === "restroom" ? ["bathroom", "washroom"] : []),
    ],
  }));
});

function equipment(area: (typeof areas)[number]): [string, string, string][] {
  if (area.id.endsWith("restroom")) return [
    ["faucet", "Restroom faucet", "plumbing"],
    ["toilet", "Restroom toilet", "plumbing"],
    ["exhaust-fan", "Restroom exhaust fan", "ventilation"],
  ];
  if (area.id.endsWith("utility-room")) return [
    ["water-heater", "Water heater", "plumbing"],
    ["air-handler", "Air handler", "hvac"],
    ["utility-light", "Utility room light", "lighting"],
  ];
  if (area.id.endsWith("loading-bay")) return [
    ["overhead-door", "Overhead door", "door"],
    ["dock-light", "Dock light", "lighting"],
    ["wall-outlet", "Wall outlet", "electrical"],
  ];
  if (area.id.endsWith("main")) return [
    ["entrance-door", "Entrance door", "door"],
    ["hallway-light", "Hallway light", "lighting"],
    ["wall-outlet", "Wall outlet", "electrical"],
  ];
  return [
    ["sink", "Shared-space sink", "plumbing"],
    ["ceiling-light", "Ceiling light", "lighting"],
    ["air-vent", "Air vent", "hvac"],
  ];
}

export const assets = areas.flatMap((area) => equipment(area).map(([key, name, assetType]) => ({
  id: `asset-${area.id.slice(5)}-${key}`,
  areaId: area.id,
  name,
  assetType,
  aliases: [key.replaceAll("-", " ")],
})));

export const categories = [
  { id: "plumbing", name: "Plumbing", description: "Leaks, faucets, toilets, sinks, and water supply." },
  { id: "electrical", name: "Electrical", description: "Outlets and building electrical services." },
  { id: "lighting", name: "Lighting", description: "Building and shared-space lights." },
  { id: "hvac", name: "Heating and cooling", description: "Temperature and ventilation issues." },
  { id: "doors-access", name: "Doors and access", description: "Building doors, locks, and access." },
  { id: "building-fabric", name: "Building fabric", description: "Walls, floors, ceilings, and roofs." },
  { id: "cleaning", name: "Cleaning", description: "Shared-space cleanliness and waste." },
  { id: "other-needs-triage", name: "Other / needs triage", description: "No supported category clearly fits." },
];

export function seedReferenceData(db: AppDatabase) {
  db.transaction((transaction) => {
    transaction.insert(schema.buildings).values(buildings).onConflictDoNothing().run();
    transaction.insert(schema.areas).values(areas).onConflictDoUpdate({
      target: schema.areas.id,
      set: { aliases: sql`excluded.aliases` },
    }).run();
    transaction.insert(schema.assets).values(assets).onConflictDoNothing().run();
    transaction.insert(schema.categories).values(categories).onConflictDoNothing().run();
  });
}
