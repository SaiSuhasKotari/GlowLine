// JavaScript hoisting: a function declaration is available before its source
// line. A const function expression here would be in the temporal dead zone.
export const emptySummary = summarizeProjects([]);

export function summarizeProjects(projects) {
  const sessions = projects.reduce((sum, project) => sum + Number(project.sessionCount || 0), 0);
  return { projects: projects.length, sessions, label: formatSessions(sessions) };
}

function formatSessions(count) {
  return count + (count === 1 ? ' session' : ' sessions');
}
