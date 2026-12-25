import { z } from "zod";
import { isMosaicText } from "./mosaic";
import type { VenueConfig } from "./types";

export class VenueConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid venue config:\n${issues.map((i) => `- ${i}`).join("\n")}`);
    this.name = "VenueConfigError";
    this.issues = issues;
  }
}

/** Limits of the typed arrays in the generated seat buffers. */
const MAX_ZONES = 256;
const MAX_SECTIONS = 65535;

const id = z.string().min(1);
const positive = z.number().positive();
const nonNegative = z.number().min(0);

const tierSchema = z.object({
  id,
  name: z.string().optional(),
  startOffset: nonNegative,
  rowCount: z.number().int().positive(),
  rowDepth: positive,
  rowRise: nonNegative,
  baseHeight: nonNegative,
  seatWidth: positive,
});

const rowSpan = z.object({ from: z.number().int().min(0), to: z.number().int().min(0) });

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a #rrggbb color");

const presentationSchema = z.object({
  seatColors: z.record(z.string(), color),
  mosaicColor: color,
  mosaic: z
    .object({
      text: z.string().refine(isMosaicText, "must use only A-Z, 0-9 and spaces"),
      tierId: id,
      centerU: z.number().min(0).max(1),
      rows: rowSpan.refine((r) => r.from < r.to, "rows.from must be less than rows.to"),
      letterWidth: positive,
      letterGap: nonNegative,
      strokeWidth: positive,
    })
    .optional(),
  ribbon: z.array(z.string().min(1)).min(1),
  boards: z.array(z.object({ text: z.string().min(1), background: color, color })).min(1),
  hospitality: z.object({ tierId: id, boxWidth: positive }).optional(),
});

const zoneSchema = z.object({
  id,
  name: z.string(),
  basePriceCents: z.number().int().min(0),
});

const sectionSchema = z
  .object({
    id,
    name: z.string(),
    tierId: id,
    kind: z.enum(["regular", "accessible"]),
    zoneId: id,
    span: z.object({
      from: z.number().min(0, "span.from must be >= 0 (sections cannot cross the origin)"),
      to: z.number().max(1, "span.to must be <= 1 (sections cannot cross the origin)"),
    }),
    rowRange: rowSpan.optional(),
    label: z.string().min(1).optional(),
    stand: z.string().min(1).optional(),
    opening: z
      .object({
        rowFrom: z.number().int().min(0),
        rowTo: z.number().int().min(0),
        width: positive,
      })
      .refine((o) => o.rowFrom < o.rowTo, "opening.rowFrom must be less than opening.rowTo")
      .optional(),
  })
  .superRefine((s, ctx) => {
    if (s.span.from > s.span.to) {
      ctx.addIssue({
        code: "custom",
        path: ["span"],
        message: "span.from must be less than span.to (sections cannot cross the origin)",
      });
    } else if (s.span.from === s.span.to) {
      ctx.addIssue({
        code: "custom",
        path: ["span"],
        message: "span.from must be less than span.to",
      });
    }
    if (s.rowRange && s.rowRange.from >= s.rowRange.to) {
      ctx.addIssue({
        code: "custom",
        path: ["rowRange"],
        message: "rowRange.from must be less than rowRange.to",
      });
    }
  });

const configSchema = z
  .object({
    id,
    name: z.string(),
    sport: z.enum(["football", "basketball"]),
    pitch: z.object({ length: positive, width: positive }),
    cornerRadius: z.number().gt(0, "cornerRadius must be greater than 0"),
    sectionGap: nonNegative,
    tiers: z.array(tierSchema).min(1),
    zones: z.array(zoneSchema).min(1),
    sections: z.array(sectionSchema).min(1),
    presentation: presentationSchema.optional(),
  })
  .superRefine((c, ctx) => {
    const maxRadius = Math.min(c.pitch.length, c.pitch.width) / 2;
    if (c.cornerRadius > maxRadius) {
      ctx.addIssue({
        code: "custom",
        path: ["cornerRadius"],
        message: `cornerRadius ${c.cornerRadius} exceeds half the smaller pitch side (${maxRadius})`,
      });
    }
  });

function path(p: ReadonlyArray<PropertyKey>): string {
  return p.map(String).join(".");
}

/** Cross-reference rules that need the whole config. Assumes the shape is valid. */
function crossChecks(c: VenueConfig): string[] {
  const issues: string[] = [];
  const tiers = new Map(c.tiers.map((t) => [t.id, t]));
  const zoneIds = new Set(c.zones.map((z) => z.id));
  const seen = new Set<string>();

  c.sections.forEach((s, i) => {
    if (seen.has(s.id)) {
      issues.push(`sections.${i}.id: duplicate section id "${s.id}"`);
    }
    seen.add(s.id);
    const tier = tiers.get(s.tierId);
    if (!tier) issues.push(`sections.${i}.tierId: unknown tier "${s.tierId}"`);
    if (!zoneIds.has(s.zoneId)) issues.push(`sections.${i}.zoneId: unknown zone "${s.zoneId}"`);
    if (tier && s.rowRange && s.rowRange.to > tier.rowCount) {
      issues.push(
        `sections.${i}.rowRange: must be within 0..${tier.rowCount} (tier "${tier.id}" rowCount)`,
      );
    }
    if (tier && s.opening && s.opening.rowTo > tier.rowCount) {
      issues.push(
        `sections.${i}.opening: must be within 0..${tier.rowCount} (tier "${tier.id}" rowCount)`,
      );
    }
  });

  const look = c.presentation;
  if (look) {
    for (const tierId of Object.keys(look.seatColors)) {
      if (!tiers.has(tierId)) {
        issues.push(`presentation.seatColors: unknown tier "${tierId}"`);
      }
    }
    if (look.hospitality && !tiers.has(look.hospitality.tierId)) {
      issues.push(`presentation.hospitality.tierId: unknown tier "${look.hospitality.tierId}"`);
    }
    if (look.mosaic) {
      const tier = tiers.get(look.mosaic.tierId);
      if (!tier) {
        issues.push(`presentation.mosaic.tierId: unknown tier "${look.mosaic.tierId}"`);
      } else if (look.mosaic.rows.to > tier.rowCount) {
        issues.push(
          `presentation.mosaic.rows: must be within 0..${tier.rowCount} (tier "${tier.id}" rowCount)`,
        );
      }
    }
  }

  c.sections.forEach((a, i) => {
    c.sections.forEach((b, j) => {
      if (j <= i || a.tierId !== b.tierId) return;
      if (a.span.from < b.span.to && b.span.from < a.span.to) {
        issues.push(
          `sections.${j}.span: section "${b.id}" overlaps section "${a.id}" in tier "${a.tierId}"`,
        );
      }
    });
  });
  return issues;
}

export function parseVenueConfig(input: unknown): VenueConfig {
  const result = configSchema.safeParse(input);
  if (!result.success) {
    throw new VenueConfigError(result.error.issues.map((i) => `${path(i.path)}: ${i.message}`));
  }
  const config = result.data as VenueConfig;
  // Seat buffers index zones with a Uint8Array and sections with a Uint16Array.
  // Checked before the quadratic cross checks so absurd inputs fail fast.
  const limits: string[] = [];
  if (config.zones.length > MAX_ZONES) {
    limits.push(`zones: at most ${MAX_ZONES} zones are supported, got ${config.zones.length}`);
  }
  if (config.sections.length > MAX_SECTIONS) {
    limits.push(
      `sections: at most ${MAX_SECTIONS} sections are supported, got ${config.sections.length}`,
    );
  }
  if (limits.length > 0) throw new VenueConfigError(limits);
  const issues = crossChecks(config);
  if (issues.length > 0) throw new VenueConfigError(issues);
  return config;
}
