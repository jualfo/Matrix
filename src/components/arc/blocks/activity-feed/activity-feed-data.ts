export type ActivityFact = { label: string; value: string; mono?: boolean };

export type ActivityEntry = {
  id: string;
  /** Area of the app, picks the badge icon. */
  kind: string;
  actor: string;
  image: string | null;
  text: string;
  area: string;
  /** YYYY-MM-DD, groups the entries. */
  day: string;
  dayTitle: string;
  dayDate: string;
  time: string;
  failed: boolean;
  facts: ActivityFact[];
};
