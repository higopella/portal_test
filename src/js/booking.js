initCommonLayout('booking');

document.addEventListener('DOMContentLoaded', async () => {
	initPageTour('booking');
	await loadEnabledRooms();
	applyEnabledRoomsToForm();
	let resolveAuthentication;
	const authenticationReady = new Promise((resolve) => {
		resolveAuthentication = resolve;
	});
	const calendarReady = initializeBookingScheduleCalendar(authenticationReady);
	const isAuthenticated = await requirePageAuthentication();
	resolveAuthentication(isAuthenticated);
	if (!isAuthenticated) return;
	document.getElementById('form-booking').addEventListener('submit', (event) => { event.preventDefault(); handleAddBooking(); });
	document.getElementById('book-start-time').addEventListener('change', updateEndTimePreview);
	document.getElementById('book-duration').addEventListener('change', updateEndTimePreview);
	document.getElementById('book-start-time').addEventListener('input', validateBookingInputs);
	document.getElementById('book-duration').addEventListener('input', validateBookingInputs);
	document.getElementById('book-room').addEventListener('change', () => {
		updateBookingRoomOptions();
		validateBookingInputs();
	});
	document.getElementById('book-subroom').addEventListener('change', validateBookingInputs);
	document.getElementById('book-date').addEventListener('change', loadAvailableTimeSlots);
	document.getElementById('book-date').addEventListener('change', validateBookingInputs);
	document.querySelectorAll('[data-duration]').forEach((button) => {
		button.addEventListener('click', () => {
			document.getElementById('book-duration').value = button.dataset.duration;
			updateEndTimePreview();
			validateBookingInputs();
		});
	});
	updateEndTimePreview();
	const params = new URLSearchParams(window.location.search);
	if (params.get('new') === '1') {
		history.replaceState(null, '', window.location.pathname);
		openBookingForm();
	} else if (params.get('edit')) {
		history.replaceState(null, '', window.location.pathname);
		openEditFromHome(params.get('edit'), params.get('date'));
	}
	await calendarReady;
});

// ホームの予約詳細から「編集」で移動してきたとき、その予約の編集フォームを開く
async function openEditFromHome(eventId, date) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
	try {
		const result = await callGasApi('getScheduleEvents', { startDate: date, endDate: date });
		if (result.success) setScheduleRooms(result.rooms);
		const event = result.success && (result.events || []).find((item) => item.id === eventId);
		if (event && isScheduleEventEditable(event)) {
			startEditBooking(event);
		} else {
			showToast('編集する予約が見つかりませんでした', 'error');
		}
	} catch (e) {
		showToast('予約を読み込めませんでした', 'error');
	}
}

async function loadEnabledRooms() {
	try {
		const res = await callGasApi('getEnabledRooms');
		if (res.success) setScheduleRooms(res.definitions);
		window.enabledRooms = (res.success && Array.isArray(res.rooms) && res.rooms.length > 0) ? res.rooms : getBookableRoomKeys();
	} catch (e) {
		window.enabledRooms = getBookableRoomKeys();
		showToast('練習場所を取得できませんでした。再読み込みしてください', 'error');
	}
}

function applyEnabledRoomsToForm() {
	const select = document.getElementById('book-room');
	if (!select) return;
	const enabled = Array.isArray(window.enabledRooms) ? window.enabledRooms : getBookableRoomKeys();
	Array.from(select.options).forEach((option) => { if (option.value) option.remove(); });
	enabled.forEach((key) => select.appendChild(new Option(getScheduleRoomDisplayName(key), key)));
}

// ③④のように部屋名のある場所だけ部屋名を必須にし、場所ごとの最大利用分数に合わせる
function updateBookingRoomOptions(selectedSubRoom) {
	const room = document.getElementById('book-room').value;
	const subRooms = getScheduleRoomSubRooms(room);
	const select = document.getElementById('book-subroom');
	const current = selectedSubRoom !== undefined ? selectedSubRoom : select.value;
	select.textContent = '';
	const placeholder = new Option('選択してください', '');
	placeholder.disabled = true;
	select.appendChild(placeholder);
	subRooms.forEach((name) => select.appendChild(new Option(name, name)));
	select.value = subRooms.indexOf(current) !== -1 ? current : '';
	select.required = subRooms.length > 0;
	document.getElementById('book-subroom-group').hidden = subRooms.length === 0;
	const maxDuration = getScheduleRoomMaxDuration(room);
	document.getElementById('book-duration').max = String(maxDuration);
	document.querySelectorAll('[data-long-duration]').forEach((button) => {
		button.hidden = Number(button.dataset.duration) > maxDuration;
	});
}

function showUniversityReservationNotice(room, subRoom) {
	const body = document.createElement('div');
	const text = document.createElement('p');
	text.className = 'user-confirm-message';
	text.textContent = `大学のシステムで${getScheduleRoomLabel(room)}（${subRoom}）の予約ができているか確認してください。`;
	const actions = document.createElement('div');
	actions.className = 'user-confirm-actions is-end';
	const closeBtn = document.createElement('button');
	closeBtn.type = 'button';
	closeBtn.className = 'btn btn-primary';
	closeBtn.textContent = '閉じる';
	closeBtn.addEventListener('click', closeModal);
	actions.appendChild(closeBtn);
	body.append(text, actions);
	showModal('大学のシステムを確認してください', body);
}

async function initializeBookingScheduleCalendar(authenticationReady) {
	const host = document.querySelector('[data-schedule-calendar]');
	bookingScheduleController = await initScheduleCalendar({
		host,
		loadEvents: async (start, end, forceRefresh) => {
			if (!await authenticationReady) throw new Error('認証が必要です');
			return fetchScheduleEventsFromGas(start, end, forceRefresh);
		},
		createEventElement: createScheduleEventElement
	});
	host.querySelectorAll('.schedule-booking-link').forEach((link) => link.addEventListener('click', (event) => {
		event.preventDefault();
		openBookingForm();
	}));
}

function openBookingForm() {
	const form = document.getElementById('form-booking');
	if (!form) return;
	showModal(editingBooking ? '予約の編集' : '新規予約', form, {
		wide: true,
		onClose: () => {
			document.getElementById('booking-form-holder').appendChild(form);
			if (editingBooking) exitEditBooking();
		}
	});
}

function createScheduleEventElement(event, isAllDay) {
	const eventElement = createScheduleEventBlock(event, isAllDay);
	const editable = isScheduleEventEditable(event);
	eventElement.addEventListener('click', () => {
		const options = {};
		if (editable) {
			options.onEdit = startEditBooking;
			if (isScheduleEventNotEnded(event)) options.onTransfer = (target) => showTransferForm(target, () => bookingScheduleController?.refresh(true));
			options.onDelete = handleDeleteBooking;
		}
		if (event.requiresKey) options.onKeyReturn = (target) => showKeyReturnForm(target, () => bookingScheduleController?.refresh(true));
		showScheduleEventDetail(event, options);
	});
	return eventElement;
}

let bookingScheduleController = null;
let editingBooking = null;

function getMinutesBetween(start, end) {
	return Math.round((new Date(end.replace(/-/g, '/').replace('T', ' ')) - new Date(start.replace(/-/g, '/').replace('T', ' '))) / 60000);
}

function startEditBooking(event) {
	const date = String(event.start).slice(0, 10);
	const duration = getMinutesBetween(event.start, event.end);
	editingBooking = { eventId: event.id, date, room: event.room, subRoom: event.subRoom || '', startTime: event.startTime, duration };
	document.getElementById('book-date').value = date;
	document.getElementById('book-start-time').value = event.startTime;
	document.getElementById('book-duration').value = String(duration);
	const roomSelect = document.getElementById('book-room');
	if (!Array.from(roomSelect.options).some((option) => option.value === event.room)) {
		roomSelect.appendChild(new Option(getScheduleRoomDisplayName(event.room), event.room));
	}
	roomSelect.value = event.room;
	updateBookingRoomOptions(event.subRoom || '');
	document.getElementById('book-band-name').value = event.title || '';
	document.getElementById('book-rep-name').value = event.repName || '';
	const transferSelect = document.getElementById('book-transfer');
	transferSelect.value = Array.from(transferSelect.options).some((option) => option.value === event.transferStatus) ? event.transferStatus : '';
	document.getElementById('btn-submit-booking').textContent = '変更を保存';
	showBookingError('');
	updateEndTimePreview();
	loadAvailableTimeSlots();
	openBookingForm();
}

function exitEditBooking() {
	editingBooking = null;
	document.getElementById('form-booking').reset();
	applyEnabledRoomsToForm();
	updateBookingRoomOptions('');
	document.getElementById('btn-submit-booking').textContent = '予約';
	document.getElementById('available-time-slots').hidden = true;
	showBookingError('');
	updateEndTimePreview();
}

function isEditScheduleUnchanged(date, room, startTime, duration) {
	return editingBooking && editingBooking.date === date && editingBooking.room === room &&
		editingBooking.startTime === startTime && editingBooking.duration === duration;
}

function updateEndTimePreview() {
	const timeVal = document.getElementById('book-start-time').value;
	const durationVal = Number(document.getElementById('book-duration').value);
	const previewEl = document.getElementById('end-time-preview');

	if (!timeVal || !Number.isInteger(durationVal) || durationVal < 1) {
		previewEl.textContent = '開始時間と利用分数を入力してください';
		return;
	}

	const [h, m] = timeVal.split(':').map(Number);
	const startDate = new Date();
	startDate.setHours(h, m, 0, 0);

	const endDate = new Date(startDate.getTime() + durationVal * 60000);
	const endHours = String(endDate.getHours()).padStart(2, '0');
	const endMinutes = String(endDate.getMinutes()).padStart(2, '0');

	previewEl.textContent = `終了予定: ${endHours}:${endMinutes}`;
}

function showBookingError(message) {
	let error = document.getElementById('booking-form-error');
	if (!error) {
		error = document.createElement('div');
		error.id = 'booking-form-error';
		error.className = 'booking-form-error';
		document.getElementById('form-booking').prepend(error);
	}
	error.textContent = message;
	error.hidden = !message;
}

function getBookingValidationError() {
	const date = document.getElementById('book-date').value;
	const startTime = document.getElementById('book-start-time').value;
	const duration = Number(document.getElementById('book-duration').value);
	const maxDuration = getScheduleRoomMaxDuration(document.getElementById('book-room').value);
	if (date) {
		const selectedDate = new Date(`${date}T00:00:00`);
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		if (selectedDate < today) return '過去の日付は予約できません';
	}
	if (date && startTime) {
		const startDateTime = new Date(`${date.replace(/-/g, '/')} ${startTime}:00`);
		if (startDateTime <= new Date()) return '過去の日時は予約できません';
		const maxDate = new Date();
		maxDate.setMonth(maxDate.getMonth() + 1);
		maxDate.setHours(23, 59, 59, 999);
		if (startDateTime > maxDate) return '1ヶ月より先の予約はできません';
	}
	if (startTime && getTimeMinutes(startTime) < 7 * 60) return '開始時間は7:00以降にしてください';
	if (duration && (!Number.isInteger(duration) || duration < 1 || duration > maxDuration)) return `利用分数は1〜${maxDuration}分で入力してください`;
	if (startTime && Number.isInteger(duration)) {
		if (getTimeMinutes(startTime) + duration > 21 * 60) return '終了時間は21:00までにしてください';
		if (maxDuration <= 120 && getTimeMinutes(startTime) + duration > 18 * 60 && duration > 90) return '18:00以降にかかる予約は最大90分までです';
	}
	return getBookingConflictMessage();
}

// 予約日の取得済みの予定で、GASと同じ重複・同時予約数の判定を先に行う（最終判定はGAS）
let bookingDayEvents = { date: '', events: [] };

function getBookingConflictMessage() {
	const date = document.getElementById('book-date').value;
	const room = document.getElementById('book-room').value;
	const startTime = document.getElementById('book-start-time').value;
	const duration = Number(document.getElementById('book-duration').value);
	const hasSubRooms = getScheduleRoomSubRooms(room).length > 0;
	const subRoom = hasSubRooms ? document.getElementById('book-subroom').value : '';
	if (!date || !room || !startTime || !Number.isInteger(duration) || duration < 1 || bookingDayEvents.date !== date) return '';
	if (editingBooking && isEditScheduleUnchanged(date, room, startTime, duration) && editingBooking.subRoom === subRoom) return '';
	const start = getTimeMinutes(startTime);
	const end = start + duration;
	const toRange = (event) => (event.isAllDay ? [0, 24 * 60] : [getTimeMinutes(event.startTime), getTimeMinutes(event.endTime)]);
	const overlapping = bookingDayEvents.events.filter((event) => {
		if (editingBooking && event.id === editingBooking.eventId) return false;
		const [eventStart, eventEnd] = toRange(event);
		return eventEnd > start && eventStart < end;
	});
	const blocking = overlapping.find((event) => {
		if ((event.blocksRooms || []).indexOf(room) === -1) return false;
		if (!hasSubRooms) return true;
		if (event.adminBooking) {
			const listed = event.blockedSubRooms?.[room] || [];
			return listed.length === 0 || listed.indexOf(subRoom) !== -1;
		}
		return Boolean(subRoom) && event.subRoom === subRoom;
	});
	if (blocking) return `すでに予約が入っています（${blocking.title}）`;
	const definition = getScheduleRoom(room);
	const maxConcurrent = definition?.maxConcurrent || 0;
	if (!maxConcurrent) return '';
	const intervals = overlapping
		.filter((event) => event.room === room && !event.adminBooking && !event.isAllDay)
		.map((event) => [Math.max(getTimeMinutes(event.startTime), start), getTimeMinutes(event.endTime)]);
	const points = [start, ...intervals.map(([intervalStart]) => intervalStart)];
	const busiest = Math.max(...points.map((point) => intervals.filter(([intervalStart, intervalEnd]) => intervalStart <= point && point < intervalEnd).length));
	return busiest + 1 > maxConcurrent ? `同じ時間帯の${definition.label}の予約は${maxConcurrent}件までです` : '';
}

function validateBookingInputs() {
	const hasInput = ['book-date', 'book-start-time', 'book-duration', 'book-room']
		.some((id) => document.getElementById(id).value);
	if (hasInput) showBookingError(getBookingValidationError());
}

// 部屋名のある場所は、場所全体の割り込み不可と同時予約数の上限に達した時間だけを埋まりとする（部屋名の重なりは予約時に確認）
function getRoomBusyIntervals(events, room) {
	const toRange = (event) => (event.isAllDay ? [0, 24 * 60] : [getTimeMinutes(event.startTime), getTimeMinutes(event.endTime)]);
	if (getScheduleRoomSubRooms(room).length === 0) return events.filter((event) => event.room === room && !event.isAllDay).map(toRange);
	const fullBlocks = events
		.filter((event) => event.adminBooking && (event.blocksRooms || []).indexOf(room) !== -1 && !(event.blockedSubRooms?.[room] || []).length)
		.map(toRange);
	const maxConcurrent = getScheduleRoom(room)?.maxConcurrent || 0;
	if (!maxConcurrent) return fullBlocks;
	const bookings = events.filter((event) => event.room === room && !event.adminBooking && !event.isAllDay).map(toRange);
	const points = [...new Set(bookings.flat())].sort((a, b) => a - b);
	const saturated = [];
	for (let i = 0; i < points.length - 1; i++) {
		const count = bookings.filter(([start, end]) => start <= points[i] && points[i] < end).length;
		if (count >= maxConcurrent) saturated.push([points[i], points[i + 1]]);
	}
	return fullBlocks.concat(saturated);
}

function buildAvailableSlots(events, room) {
	const occupied = getRoomBusyIntervals(events, room).sort((a, b) => a[0] - b[0]);
	const slots = [];
	let cursor = 7 * 60;
	occupied.forEach(([start, end]) => {
		if (start > cursor) slots.push([cursor, start]);
		cursor = Math.max(cursor, end);
	});
	if (cursor < 21 * 60) slots.push([cursor, 21 * 60]);
	return slots.map(([start, end]) => `${formatTimeMinutes(start)}〜${formatTimeMinutes(end)}`);
}

async function loadAvailableTimeSlots() {
	const date = document.getElementById('book-date').value;
	const container = document.getElementById('available-time-slots');
	if (!date) {
		container.hidden = true;
		container.textContent = '';
		return;
	}
	container.hidden = false;
	container.textContent = '空き時間を確認中...';
	try {
		const result = await callGasApi('getScheduleEvents', { startDate: date, endDate: date });
		if (!result.success) throw new Error(result.error);
		bookingDayEvents = { date, events: result.events || [] };
		validateBookingInputs();
		container.textContent = '';
		const enabled = Array.isArray(window.enabledRooms) ? window.enabledRooms : getBookableRoomKeys();
		const otherEvents = (result.events || []).filter((event) => !editingBooking || event.id !== editingBooking.eventId);
		enabled.forEach((room) => {
			const row = document.createElement('div');
			row.className = 'available-time-row';
			const label = document.createElement('span');
			label.textContent = getScheduleRoomDisplayName(room);
			const value = document.createElement('span');
			value.textContent = buildAvailableSlots(otherEvents, room).join('、') || '空きなし';
			row.append(label, value);
			container.appendChild(row);
		});
	} catch (error) {
		container.textContent = '空き時間を取得できませんでした';
	}
}

async function handleAddBooking() {
	const date = document.getElementById('book-date').value;
	const room = document.getElementById('book-room').value;
	const startTime = document.getElementById('book-start-time').value;
	const duration = Number(document.getElementById('book-duration').value);
	const bandName = document.getElementById('book-band-name').value.trim();
	const repName = document.getElementById('book-rep-name').value.trim();
	const transferStatus = document.getElementById('book-transfer').value;
	const subRooms = getScheduleRoomSubRooms(room);
	const subRoom = subRooms.length > 0 ? document.getElementById('book-subroom').value : '';
	const maxDuration = getScheduleRoomMaxDuration(room);
	const btn = document.getElementById('btn-submit-booking');
	showBookingError('');
	if (!date || !startTime || !room || !bandName || !repName || !transferStatus || !Number.isInteger(duration)) {
		showBookingError('必須項目を入力してください');
		return;
	}
	if (subRooms.length > 0 && subRooms.indexOf(subRoom) === -1) {
		showBookingError('部屋名を選択してください');
		return;
	}
	if (duration < 1 || duration > maxDuration) {
		showBookingError(`利用分数は1〜${maxDuration}分で入力してください`);
		return;
	}
	const conflictMessage = getBookingConflictMessage();
	if (conflictMessage) {
		showBookingError(conflictMessage);
		return;
	}
	const placeData = subRooms.length > 0 ? { room, subRoom } : { room };
	const notifyUniversity = () => {
		if (subRooms.length > 0) showUniversityReservationNotice(room, subRoom);
	};

	if (editingBooking) {
		if (!isEditScheduleUnchanged(date, room, startTime, duration)) {
			const scheduleError = getBookingValidationError();
			if (scheduleError) {
				showBookingError(scheduleError);
				return;
			}
		}
		const updateData = { eventId: editingBooking.eventId, date, ...placeData, startTime, duration, bandName, repName, transferStatus };
		let updated = false;
		await withButtonLoading(btn, async () => {
			const res = await callGasApi('updateBooking', updateData);
			if (res.success) {
				updated = true;
				await clearScheduleDeviceCache();
				showToast('予約を変更しました');
			} else {
				showBookingError(res.error || '変更に失敗しました');
			}
		}, '保存中...');
		if (updated) {
			closeModal();
			notifyUniversity();
			bookingScheduleController?.refresh(true);
		}
		return;
	}

	const startDateTime = new Date(`${date.replace(/-/g, '/')} ${startTime}:00`);
	const now = new Date();
	if (startDateTime <= now) {
		showBookingError('過去の日時は予約できません');
		return;
	}

	const maxDate = new Date();
	maxDate.setMonth(maxDate.getMonth() + 1);
	maxDate.setHours(23, 59, 59, 999);
	if (startDateTime > maxDate) {
		showBookingError('1ヶ月より先の予約はできません');
		return;
	}

	const endDateTime = new Date(startDateTime.getTime() + duration * 60000);
	const limit18 = new Date(startDateTime);
	limit18.setHours(18, 0, 0, 0);
	if (maxDuration <= 120 && endDateTime > limit18 && duration > 90) {
		showBookingError('18:00を超える予約は最大90分までです');
		return;
	}
	if (getTimeMinutes(startTime) < 7 * 60 || getTimeMinutes(startTime) + duration > 21 * 60) {
		showBookingError('予約は7:00〜21:00の範囲で入力してください');
		return;
	}

	const payloadData = { date, ...placeData, startTime, duration, bandName, repName, transferStatus };

	let added = false;
	await withButtonLoading(btn, async () => {
		const res = await callGasApi('addEventToCalendar', payloadData);
		if (res.success) {
			added = true;
			await clearScheduleDeviceCache();
			showToast('予約が完了しました');
			document.getElementById('form-booking').reset();
			updateBookingRoomOptions('');
			updateEndTimePreview();
			document.getElementById('available-time-slots').hidden = true;
		} else {
			showBookingError(res.error || '予約に失敗しました');
		}
	}, '予約中...');
	if (added) {
		closeModal();
		notifyUniversity();
		bookingScheduleController?.refresh(true);
	}
}

async function handleDeleteBooking(event, buttonEl) {
	if (!confirm(`「${event.title}」（${event.startTime}-${event.endTime}）の予約を本当に削除しますか？`)) return;
	let deleted = false;
	await withButtonLoading(buttonEl, async () => {
		try {
			const res = await callGasApi('deleteEventById', { eventId: event.id });
			if (res.success) {
				deleted = true;
				showToast('予約を削除しました');
			} else {
				showToast(res.error || '削除に失敗しました', 'error');
			}
		} catch (e) {
			showToast('削除に失敗しました', 'error');
		}
	}, '削除中...');
	if (!deleted) return;
	closeModal();
	await clearScheduleDeviceCache();
	bookingScheduleController?.refresh(true);
}
