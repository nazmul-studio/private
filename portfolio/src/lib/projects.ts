import { queryOptions } from "@tanstack/react-query";

import { getPublishedProjects, getSiteImages } from "@/lib/projects.functions";

export type ProjectCard = {
  id: string;
  title: string;
  category: string;
  year: string;
  description: string;
  image_url: string;
  link_url: string;
};

// Published projects, in the order set in the vault's portfolio admin page.
export const publishedProjectsQuery = queryOptions({
  queryKey: ["projects", "published"],
  queryFn: async (): Promise<ProjectCard[]> => (await getPublishedProjects()).projects,
  staleTime: 60_000,
});

export const siteImagesQuery = queryOptions({
  queryKey: ["site", "images"],
  queryFn: () => getSiteImages(),
  staleTime: 60_000,
});
