// Scheme-finder answers, kept in memory for the session (not personal data worth storing).
let answers: Record<string, string> = {};
export function create(next?: Record<string, string>) { if (next) answers = next; return answers; }
