//src/features/governor/services/validators.ts
import { z } from "zod";

import { ethiopianPhoneField } from "@/shared/validations/fields";

// Allowed regions for your Sovereign System
export const AssignedRegionEnum = z.enum([
  "North",
  "South",
  "East",
  "West",
  "Central",
]);

// Zod schema for a spiritual father profile

export const SpiritualFatherSchema = z.object({
  fullName: z.string().min(3, "ሙሉ ስም ያስፈልጋል"),
  title: z.string().min(1, "መንፈሳዊ ማዕረግ ይምረጡ"),
  secularTitle: z.string().optional(),
  email: z.string().email("ትክክለኛ ኢሜይል ያስገቡ"),
  phone: ethiopianPhoneField(),
  diocese: z.string().min(2, "ሀገረ ስብከት ያስፈልጋል"),
  parish: z.string().min(3, "ደብር/ገዳም ያስፈልጋል"),
  academics: z.string().min(2, "የትምህርት ዝግጅት ያስፈልጋል"),
  languages: z.array(z.string()),
  photoUrl: z.string().optional(),
});

export type SpiritualFatherProfile = z.infer<typeof SpiritualFatherSchema>;
