import { z } from "zod";

/** « AAAA-MM-JJ » qui existe vraiment (pas de 31 février, que Date décalerait en mars). */
export const realDay = z.string().refine((d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}, "Cette date n'est pas valable. Choisis-en une autre.");

/**
 * Schema for PATCH bodies: every field optional and, unlike a bare
 * `.partial()`, no `.default()` applied. Since zod 4, defaults still fire on
 * optional fields, so `schema.partial()` would turn a missing field into its
 * default and a PATCH would silently reset it (e.g. a task's notes or members).
 */
export function patchSchema<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [key, field instanceof z.ZodDefault ? field.unwrap() : field]),
  );
  return z.object(shape).partial() as unknown as ReturnType<z.ZodObject<Shape>["partial"]>;
}
