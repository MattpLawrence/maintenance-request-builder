import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const buildings = sqliteTable("buildings", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
});

export const areas = sqliteTable("areas", {
  id: text("id").primaryKey(),
  buildingId: text("building_id").notNull().references(() => buildings.id),
  name: text("name").notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>().notNull(),
});

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  areaId: text("area_id").notNull().references(() => areas.id),
  name: text("name").notNull(),
  assetType: text("asset_type").notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>().notNull(),
});

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
});

export const requests = sqliteTable("requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  description: text("description").notNull(),
  areaId: text("area_id").notNull().references(() => areas.id),
  landmark: text("landmark"),
  categoryId: text("category_id").notNull().references(() => categories.id),
  assetId: text("asset_id").references(() => assets.id),
  reporterName: text("reporter_name").notNull(),
  reporterEmail: text("reporter_email").notNull(),
  createdAt: text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
});
