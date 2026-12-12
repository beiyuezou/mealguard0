import { z } from "zod";
import { ALLERGENS, COOKING, GROUPS, MEALS, RESTRICTIONS } from "./nutrition";

export const menuItemSchema = z.object({
  day: z.number().int().min(1).max(7),
  meal: z.enum(MEALS),
  name: z.string().trim().min(1).max(40),
  groups: z.array(z.enum(GROUPS)).max(3),
  cooking: z.enum(COOKING),
  processed: z.boolean(),
  sugary: z.boolean(),
  spicy: z.boolean(),
  cilantro: z.boolean(),
  allergens: z.array(z.enum(ALLERGENS)).max(4),
});
export const menuItemsSchema = z.array(menuItemSchema).max(150);

const rating = z.number().int().min(1).max(5);
export const feedbackSchema = z.object({
  menuId: z.string().uuid(),
  liked: z.array(z.string().max(40)).max(20),
  disliked: z.array(z.string().max(40)).max(20),
  wish: z.string().trim().max(20),
  restrictions: z.array(z.enum(RESTRICTIONS)).max(6),
  ratings: z.object({ hygiene: rating, environment: rating, variety: rating, price: rating, speed: rating, freshness: rating }),
});

export const menuUploadSchema = z.object({
  text: z.string().trim().min(10).max(6000),
  canteenName: z.string().trim().min(1).max(60),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  publish: z.boolean(),
});
