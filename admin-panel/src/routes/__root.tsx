import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { Toaster } from "sonner";
import type { ReactNode } from "react";
import css from "../styles.css?url";
export const Route = createRootRoute({
 head: () => ({meta:[{charSet:"utf-8"},{name:"viewport",content:"width=device-width, initial-scale=1"}],links:[{rel:"stylesheet",href:css},{rel:"stylesheet",href:"https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Great+Vibes&family=Inter:wght@400;500;600&display=swap"}]}),
 shellComponent: ({children}:{children:ReactNode}) => <html lang="en"><head><HeadContent /></head><body>{children}<Scripts /></body></html>,
 component: () => <><Outlet /><Toaster theme="dark" position="bottom-center" /></>
});
