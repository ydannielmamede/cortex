export function resolveCalendarDrop(activeData, overData, overId) {
  if (!activeData || !overData) return null

  if (overData.type === 'undated-tasks' && activeData.calendarEvent) {
    const calendarEvent = activeData.calendarEvent
    if (calendarEvent.rule_id || calendarEvent.completed) return null
    return { type: 'remove-deadline', calendarEvent }
  }

  if (overData.type === 'calendar-day' && typeof overId === 'string') {
    if (activeData.undatedTask) {
      return { type: 'set-deadline', task: activeData.undatedTask, dayKey: overId }
    }
    if (activeData.calendarEvent) {
      return { type: 'move-event', calendarEvent: activeData.calendarEvent, dayKey: overId }
    }
  }

  return null
}
