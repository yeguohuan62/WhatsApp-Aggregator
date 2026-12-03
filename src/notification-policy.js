function shouldNotifyUnreadIncrease(options) {
  const {
    previousCount,
    nextCount,
    isActive,
    now,
    lastGlobalAt = Number.NEGATIVE_INFINITY,
    lastAccountAt = Number.NEGATIVE_INFINITY,
    globalThrottleMs = 8000,
    accountThrottleMs = 12000
  } = options || {};

  if (!Number.isSafeInteger(previousCount) || previousCount < 0) return false;
  if (!Number.isSafeInteger(nextCount) || nextCount <= previousCount) return false;
  if (isActive) return false;
  if (!Number.isFinite(now)) return false;
  if (now - lastGlobalAt < globalThrottleMs) return false;
  if (now - lastAccountAt < accountThrottleMs) return false;
  return true;
}

module.exports = { shouldNotifyUnreadIncrease };
