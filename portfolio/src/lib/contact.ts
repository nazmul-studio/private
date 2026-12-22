import { z } from "zod";

export const BUDGETS = ["Not sure yet", "Under $2k", "$2k – $5k", "$5k – $10k", "$10k+"] as const;

// What the contact form sends. `website` is a hidden field people leave empty.
export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please add your name").max(120),
  email: z.string().trim().email("Please add a valid email").max(200),
  company: z.string().trim().max(160),
  budget: z.string().trim().max(40),
  message: z.string().trim().min(10, "Tell me a little more (10 characters or more)").max(4000),
  website: z.string().max(200),
});

export type ContactInput = z.infer<typeof contactSchema>;
