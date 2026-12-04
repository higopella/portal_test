initCommonLayout('calendar');

document.addEventListener('DOMContentLoaded', async () => {
	const host = document.querySelector('[data-schedule-calendar]');
	if (!host) return;

	await initScheduleCalendar({
		host,
		defaultView: 'day',
		loadEvents: fetchScheduleEventsFromGas,
		createEventElement: createPublicScheduleEvent
	});
});

function createPublicScheduleEvent(event, isAllDay) {
	const element = createScheduleEventBlock(event, isAllDay);
	element.addEventListener('click', () => showScheduleEventDetail(event));
	return element;
}
