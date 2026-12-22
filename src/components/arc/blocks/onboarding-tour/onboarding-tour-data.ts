/** Sample checklist and app content for the onboarding tour block. Point targets at data-tour attributes in your own layout. */
import type { PersonId } from "../../lib/media";

export type TourStep = {
  id: string;
  /** Checklist label and tooltip title. */
  title: string;
  /** One or two sentences shown in the tooltip. */
  body: string;
  /** Value of the data-tour attribute the step points at. Steps without a target only appear in the checklist. */
  target?: string;
  /** Already finished when the tour loads. */
  done?: boolean;
};

export const tourSteps: TourStep[] = [
  { id: "workspace", title: "Set up your workspace", body: "Name, logo, and time zone are in place.", done: true },
  { id: "create", title: "Create a project", body: "Projects hold tasks, docs, and releases. Start one for what you are working on this week.", target: "create" },
  { id: "invite", title: "Invite your team", body: "Bring in the people you work with. They join as members and can see every public project.", target: "invite" },
  { id: "github", title: "Connect GitHub", body: "Link pull requests to tasks so status moves on its own when code merges.", target: "github" },
  { id: "notifications", title: "Tune notifications", body: "Choose what reaches you so the inbox stays about work you own.", target: "notifications" },
];

export type SampleProject = { id: string; name: string; status: string; tone: "ok" | "warning" | "muted"; due: string; people: PersonId[] };

export const sampleProjects: SampleProject[] = [
  { id: "p1", name: "Website refresh", status: "On track", tone: "ok", due: "Oct 14", people: ["emma-collins", "marcus-johnson", "jasmine-brooks"] },
  { id: "p2", name: "Atlas mobile 2.0", status: "At risk", tone: "warning", due: "Nov 2", people: ["mateo-alvarez", "olivia-bennett"] },
  { id: "p3", name: "Q4 pricing test", status: "Planning", tone: "muted", due: "Dec 1", people: ["chloe-nguyen", "ava-mitchell", "ryan-sullivan"] },
];

export const teamSample: PersonId[] = ["emma-collins", "marcus-johnson", "olivia-bennett"];
export const invitee: PersonId = "daniel-kim";
