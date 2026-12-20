// Self-hosted Lucide icons (tree-shaken: only the icons imported here are bundled).
import {
  House, Shield, ShieldCheck, ShieldAlert, ShieldOff, Map, MapPin, Baby, Landmark, MessageCircle, MessagesSquare,
  Settings, Siren, Mic, MicOff, AudioLines, Footprints, PhoneIncoming, Phone, PhoneCall, PhoneOff, Users, UserPlus,
  WifiOff, Moon, Zap, Accessibility, Flag, Car, Route, Store, CloudLightning, QrCode, HeartPulse, Syringe, Smile,
  Salad, Stethoscope, ToyBrick, Search, FileText, ListChecks, Bot, BookOpen, FilePen, ScanSearch, UserSearch,
  ImageOff, Bluetooth, LifeBuoy, Lock, LockKeyhole, LockOpen, Calculator, KeyRound, Download, Languages, Bell,
  BellRing, Info, Check, X, ChevronRight, ChevronDown, ChevronLeft, ArrowRight, ArrowUpRight, ArrowLeft, Plus, Minus,
  Menu, Sun, MoonStar, Star, Clock, Timer, Navigation, Navigation2, Compass, Send, MessageSquareText, Video, Battery,
  BatteryLow, Vibrate, Hand, Eye, EyeOff, Ear, EarOff, Volume2, Play, Pause, Square, RotateCcw, Trash2, Pencil,
  Share2, Copy, Upload, Camera, Image, Fingerprint, Radio, Activity, TriangleAlert, CircleCheck, CircleAlert,
  LoaderCircle, Sparkles, Heart, Hospital, Building2, Tent, Waves, Wind, Scale, Gavel, IndianRupee, Wallet,
  CalendarDays, CalendarCheck, Smartphone, Signal, SignalLow, Wifi, Globe, ExternalLink, Link, LocateFixed, Layers,
  Flame, Brain, HandHeart, GraduationCap, Briefcase, Megaphone, FolderLock, Pill, Soup, Clipboard, ClipboardCheck,
  Printer, CircleHelp, BadgeCheck, UserRound, Ambulance, Hourglass, Lightbulb, Package, Backpack, PersonStanding,
  TreePine, School, Sprout, HeartHandshake, ScanLine, Ticket, Repeat, Power, BatteryWarning, RadioTower, Scan,
  Keyboard, Delete, Equal, Divide, Percent, WandSparkles, CloudRainWind, ScrollText, NotebookPen, Milk, Hash, Gift, Thermometer, Droplets, Bus, Mountain, Apple,
  LayoutDashboard, History, CarTaxiFront, CalendarHeart, UsersRound, LogOut, LogIn, PanelLeftClose, PanelLeftOpen, Mail, CircleUserRound,
  VideoOff, Flashlight, Magnet, BluetoothSearching, ShieldQuestion,
} from 'lucide';

const set = {
  House, Shield, ShieldCheck, ShieldAlert, ShieldOff, Map, MapPin, Baby, Landmark, MessageCircle, MessagesSquare,
  Settings, Siren, Mic, MicOff, AudioLines, Footprints, PhoneIncoming, Phone, PhoneCall, PhoneOff, Users, UserPlus,
  WifiOff, Moon, Zap, Accessibility, Flag, Car, Route, Store, CloudLightning, QrCode, HeartPulse, Syringe, Smile,
  Salad, Stethoscope, ToyBrick, Search, FileText, ListChecks, Bot, BookOpen, FilePen, ScanSearch, UserSearch,
  ImageOff, Bluetooth, LifeBuoy, Lock, LockKeyhole, LockOpen, Calculator, KeyRound, Download, Languages, Bell,
  BellRing, Info, Check, X, ChevronRight, ChevronDown, ChevronLeft, ArrowRight, ArrowUpRight, ArrowLeft, Plus, Minus,
  Menu, Sun, MoonStar, Star, Clock, Timer, Navigation, Navigation2, Compass, Send, MessageSquareText, Video, Battery,
  BatteryLow, Vibrate, Hand, Eye, EyeOff, Ear, EarOff, Volume2, Play, Pause, Square, RotateCcw, Trash2, Pencil,
  Share2, Copy, Upload, Camera, Image, Fingerprint, Radio, Activity, TriangleAlert, CircleCheck, CircleAlert,
  LoaderCircle, Sparkles, Heart, Hospital, Building2, Tent, Waves, Wind, Scale, Gavel, IndianRupee, Wallet,
  CalendarDays, CalendarCheck, Smartphone, Signal, SignalLow, Wifi, Globe, ExternalLink, Link, LocateFixed, Layers,
  Flame, Brain, HandHeart, GraduationCap, Briefcase, Megaphone, FolderLock, Pill, Soup, Clipboard, ClipboardCheck,
  Printer, CircleHelp, BadgeCheck, UserRound, Ambulance, Hourglass, Lightbulb, Package, Backpack, PersonStanding,
  TreePine, School, Sprout, HeartHandshake, ScanLine, Ticket, Repeat, Power, BatteryWarning, RadioTower, Scan,
  Keyboard, Delete, Equal, Divide, Percent, WandSparkles, CloudRainWind, ScrollText, NotebookPen, Milk, Hash, Gift, Thermometer, Droplets, Bus, Mountain, Apple,
  LayoutDashboard, History, CarTaxiFront, CalendarHeart, UsersRound, LogOut, LogIn, PanelLeftClose, PanelLeftOpen, Mail, CircleUserRound, VideoOff, Flashlight, Magnet, BluetoothSearching, ShieldQuestion,
};

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').replace(/([a-zA-Z])([0-9])/g, '$1-$2').toLowerCase();
const byName = {};
for (const [k, v] of Object.entries(set)) byName[kebab(k)] = v;

const attr = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');
const cache = new globalThis.Map();

/** Returns an SVG string for a Lucide icon by kebab-case name, e.g. icon('shield-check'). */
export function iconSvg(name, extra = '') {
  const key = name + '|' + extra;
  if (cache.has(key)) return cache.get(key);
  const node = byName[name] || byName['circle-help'];
  const [, , children] = node;
  const inner = children.map(([tag, a]) => `<${tag} ${attr(a)}/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" ${extra}>${inner}</svg>`;
  cache.set(key, svg);
  return svg;
}

export const hasIcon = (name) => Boolean(byName[name]);
