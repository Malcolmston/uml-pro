import { z } from "zod";

// what an account needs, checked by the server
const name = z.string().trim().min(1, "Enter your name.").max(80, "Use a shorter name.");
const age = z.number("Enter your age.").int("Enter your age in whole years.").min(13, "You need to be 13 or older to have an account.").max(120, "Enter your real age.");
const username = z.string().min(3, "Use at least 3 characters for the username.").max(30, "Use at most 30 characters for the username.")
    .regex(/^\w+$/, "Use only letters, numbers and underscores for the username.");

export const NewAccount = z.object({ name, age, username, password: z.string() });
export const AccountChange = z.object({ name, age, username, retentionDays:z.union([z.literal(0),z.literal(30),z.literal(90),z.literal(365)]) }).partial();
