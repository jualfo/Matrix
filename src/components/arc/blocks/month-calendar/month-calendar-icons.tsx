import { Add01Icon, Airplane01Icon, ArrowLeft01Icon, ArrowRight01Icon, Briefcase01Icon, Calendar01Icon, Calendar03Icon, Clock01Icon, Flag01Icon, InboxIcon, KeyboardIcon, Layers01Icon, Location01Icon, Logout01Icon, PencilEdit02Icon, Plant01Icon, Rocket01Icon, UserAdd01Icon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { glyph } from "../../screen-shell/screen-glyph";

export type ScreenGlyph = ReturnType<typeof glyph>;

export const Briefcase = glyph(Briefcase01Icon);
export const CalendarClock = glyph(Calendar01Icon);
export const CalendarDays = glyph(Calendar03Icon);
export const ChevronLeft = glyph(ArrowLeft01Icon);
export const ChevronRight = glyph(ArrowRight01Icon);
export const Clock = glyph(Clock01Icon);
export const Flag = glyph(Flag01Icon);
export const Inbox = glyph(InboxIcon);
export const Keyboard = glyph(KeyboardIcon);
export const Layers = glyph(Layers01Icon);
export const LogOut = glyph(Logout01Icon);
export const MapPin = glyph(Location01Icon);
export const Pencil = glyph(PencilEdit02Icon);
export const Plane = glyph(Airplane01Icon);
export const Plus = glyph(Add01Icon);
export const Rocket = glyph(Rocket01Icon);
export const Sprout = glyph(Plant01Icon);
export const UserPlus = glyph(UserAdd01Icon);
export const Users = glyph(UserGroupIcon);
