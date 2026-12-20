export interface ModuleScopeInfo {
  hasSchool: boolean;
  hasCoaching: boolean;
  isHybrid: boolean;
  scopeTitle: string;
  studentLabel: string;
}

/**
 * Resolves dynamic module scope tags and display labels from licensed School/Coaching subscriptions.
 */
export function getModuleScopeInfo(hasSchool: boolean, hasCoaching: boolean): ModuleScopeInfo {
  const isHybrid = hasSchool && hasCoaching;
  if (isHybrid) {
    return {
      hasSchool: true,
      hasCoaching: true,
      isHybrid: true,
      scopeTitle: 'School, Coaching & Hybrid',
      studentLabel: 'Class, Coaching ya Hybrid'
    };
  }
  if (hasCoaching) {
    return {
      hasSchool: false,
      hasCoaching: true,
      isHybrid: false,
      scopeTitle: 'Coaching Batches',
      studentLabel: 'Coaching Batch'
    };
  }
  return {
    hasSchool,
    hasCoaching: false,
    isHybrid: false,
    scopeTitle: 'School Classes',
    studentLabel: 'School Class'
  };
}
