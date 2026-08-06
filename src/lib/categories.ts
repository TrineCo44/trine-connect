export const JOB_CATEGORIES = [
  "Writing & Translation",
  "Graphic & Design",
  "Web & App Development",
  "Digital Marketing",
  "Video & Animation",
  "Admin & Data Entry",
  "Voice & Audio",
  "Business & Consulting",
] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number];

export const JOB_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "budget_desc", label: "Budget: high to low" },
  { value: "budget_asc", label: "Budget: low to high" },
] as const;

export type JobSort = (typeof JOB_SORTS)[number]["value"];
