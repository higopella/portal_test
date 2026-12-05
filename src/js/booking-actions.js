/**
 * 予約の詳細から行う操作（譲る・鍵の登録など）を、予約ページとホームで共有する (src/js/booking-actions.js)
 */

function getTimeMinutes(value) {
	const [hours, minutes] = value.split(':').map(Number);
	return hours * 60 + minutes;
}

function formatTimeMinutes(minutes) {
	return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function isScheduleEventEditable(event) {
	return Boolean(event.id) && !event.adminBooking && !event.isAllDay && getBookableRoomKeys().indexOf(event.room) !== -1;
}

function isScheduleEventNotEnded(event) {
	return new Date(String(event.end).replace(/-/g, '/').replace('T', ' ')) > new Date();
}

function buildTransferSegments(event, transferStart, transferEnd, receiverName) {
	const start = getTimeMinutes(event.startTime);
	const end = getTimeMinutes(event.endTime);
	const segments = [];
	if (transferStart > start) segments.push({ from: start, to: transferStart, label: `${event.title}（譲りました）`, isReceiver: false });
	segments.push({ from: transferStart, to: transferEnd, label: `${receiverName || '譲る相手'}（譲られました）`, isReceiver: true });
	if (transferEnd < end) segments.push({ from: transferEnd, to: end, label: `${event.title}（譲りました）`, isReceiver: false });
	return segments;
}

function showTransferForm(event, onDone) {
	const start = getTimeMinutes(event.startTime);
	const end = getTimeMinutes(event.endTime);
	const middle = start + Math.floor((end - start) / 2);
	const body = document.createElement('div');
	body.className = 'transfer-form';

	const summary = document.createElement('p');
	summary.className = 'transfer-summary';
	summary.textContent = `予約: ${event.startTime}-${event.endTime} ${event.title}${event.transferStatus ? `（${event.transferStatus}）` : ''}`;

	const presets = document.createElement('div');
	presets.className = 'duration-presets';
	const timeRow = document.createElement('div');
	timeRow.className = 'transfer-time-row';
	const createTimeInput = (label, value) => {
		const wrap = document.createElement('label');
		wrap.className = 'transfer-time-label';
		wrap.textContent = label;
		const input = document.createElement('input');
		input.type = 'time';
		input.step = '60';
		input.min = event.startTime;
		input.max = event.endTime;
		input.className = 'form-control';
		input.value = formatTimeMinutes(value);
		wrap.appendChild(input);
		timeRow.appendChild(wrap);
		return input;
	};
	const isSecondHalf = event.transferStatus === '後半';
	const fromInput = createTimeInput('譲る開始', isSecondHalf ? middle : start);
	const toInput = createTimeInput('譲る終了', isSecondHalf ? end : middle);
	[['前半', start, middle], ['後半', middle, end]].forEach(([label, from, to]) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'duration-preset';
		button.textContent = label;
		button.addEventListener('click', () => {
			fromInput.value = formatTimeMinutes(from);
			toInput.value = formatTimeMinutes(to);
			updatePreview();
		});
		presets.appendChild(button);
	});

	const bar = document.createElement('div');
	bar.className = 'transfer-bar';
	const track = document.createElement('div');
	track.className = 'transfer-bar-track';
	bar.appendChild(track);
	const barHint = document.createElement('p');
	barHint.className = 'transfer-bar-hint';
	barHint.textContent = 'つまみを左右に動かすと、1分単位で譲る時間を調整できます';
	const total = Math.max(end - start, 1);
	// 指でも1分ずつ合わせやすいよう、バーが短いときは少なくとも6px動かして1分にする
	const MIN_PX_PER_MINUTE = 6;
	const createHandle = (input, isStart) => {
		const handle = document.createElement('button');
		handle.type = 'button';
		handle.className = 'transfer-handle';
		handle.setAttribute('aria-label', isStart ? '譲る開始時刻' : '譲る終了時刻');
		const label = document.createElement('span');
		label.className = 'transfer-handle-label';
		handle.appendChild(label);
		const setMinutes = (value) => {
			const other = getTimeMinutes((isStart ? toInput : fromInput).value || formatTimeMinutes(isStart ? end : start));
			const clamped = isStart ? Math.min(Math.max(value, start), other - 1) : Math.max(Math.min(value, end), other + 1);
			input.value = formatTimeMinutes(clamped);
			updatePreview();
		};
		let drag = null;
		handle.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			handle.setPointerCapture(e.pointerId);
			const pxPerMinute = Math.max(track.getBoundingClientRect().width / total, MIN_PX_PER_MINUTE);
			drag = { x: e.clientX, minutes: getTimeMinutes(input.value || formatTimeMinutes(isStart ? start : end)), pxPerMinute };
			handle.classList.add('is-dragging');
			handle.focus();
		});
		handle.addEventListener('pointermove', (e) => {
			if (!drag) return;
			setMinutes(drag.minutes + Math.round((e.clientX - drag.x) / drag.pxPerMinute));
		});
		const endDrag = () => {
			drag = null;
			handle.classList.remove('is-dragging');
		};
		handle.addEventListener('pointerup', endDrag);
		handle.addEventListener('pointercancel', endDrag);
		handle.addEventListener('keydown', (e) => {
			if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
			e.preventDefault();
			setMinutes(getTimeMinutes(input.value || formatTimeMinutes(isStart ? start : end)) + (e.key === 'ArrowRight' ? 1 : -1));
		});
		bar.appendChild(handle);
		return { handle, label };
	};
	const startHandle = createHandle(fromInput, true);
	const endHandle = createHandle(toInput, false);
	const positionHandles = () => {
		[[startHandle, fromInput, start], [endHandle, toInput, end]].forEach(([item, input, fallback]) => {
			const minutes = Math.min(Math.max(input.value ? getTimeMinutes(input.value) : fallback, start), end);
			item.handle.style.left = `${((minutes - start) / total) * 100}%`;
			item.label.textContent = formatTimeMinutes(minutes);
		});
	};
	const createTextInput = (labelText, placeholder) => {
		const group = document.createElement('div');
		group.className = 'form-group';
		const label = document.createElement('label');
		label.className = 'form-label';
		label.textContent = labelText;
		const input = document.createElement('input');
		input.type = 'text';
		input.className = 'form-control';
		input.placeholder = placeholder;
		label.appendChild(input);
		group.appendChild(label);
		body.appendChild(group);
		return input;
	};
	const preview = document.createElement('div');
	preview.className = 'transfer-preview';
	const error = document.createElement('div');
	error.className = 'booking-form-error';
	error.hidden = true;

	body.append(summary, presets, timeRow, bar, barHint);
	const bandInput = createTextInput('譲る相手のバンド名', '例: バンドB');
	const repInput = createTextInput('譲る相手の代表者名', '例: 肥後');
	body.append(preview, error);

	const actions = document.createElement('div');
	actions.className = 'transfer-actions';
	const cancelBtn = document.createElement('button');
	cancelBtn.type = 'button';
	cancelBtn.className = 'btn';
	cancelBtn.textContent = 'キャンセル';
	cancelBtn.addEventListener('click', closeModal);
	const submitBtn = document.createElement('button');
	submitBtn.type = 'button';
	submitBtn.className = 'btn btn-primary';
	submitBtn.textContent = '譲る';
	actions.append(cancelBtn, submitBtn);
	body.appendChild(actions);

	const getRange = () => {
		if (!fromInput.value || !toInput.value) return null;
		const from = getTimeMinutes(fromInput.value);
		const to = getTimeMinutes(toInput.value);
		return from >= start && to <= end && from < to ? { from, to } : null;
	};
	function updatePreview() {
		const range = getRange();
		track.textContent = '';
		preview.textContent = '';
		positionHandles();
		if (!range) {
			preview.textContent = `譲る時間は${event.startTime}〜${event.endTime}の範囲で、開始より後の終了時刻を指定してください`;
			return;
		}
		const segments = buildTransferSegments(event, range.from, range.to, bandInput.value.trim());
		segments.forEach((segment) => {
			const part = document.createElement('span');
			part.className = `transfer-bar-part${segment.isReceiver ? ' is-receiver' : ''}`;
			part.style.flexGrow = String(segment.to - segment.from);
			track.appendChild(part);
		});
		preview.textContent = segments.map((segment) => `${formatTimeMinutes(segment.from)}-${formatTimeMinutes(segment.to)} ${segment.label}`).join('\n');
	}
	[fromInput, toInput, bandInput].forEach((input) => input.addEventListener('input', updatePreview));

	submitBtn.addEventListener('click', async () => {
		const range = getRange();
		const bandName = bandInput.value.trim();
		const repName = repInput.value.trim();
		const message = !range ? `譲る時間は${event.startTime}〜${event.endTime}の範囲で指定してください`
			: (!bandName || !repName) ? '譲る相手のバンド名と代表者名を入力してください' : '';
		error.textContent = message;
		error.hidden = !message;
		if (message) return;
		let transferred = false;
		await withButtonLoading(submitBtn, async () => {
			try {
				const res = await callGasApi('transferBooking', {
					eventId: event.id,
					transferStart: formatTimeMinutes(range.from),
					transferEnd: formatTimeMinutes(range.to),
					bandName,
					repName
				});
				if (res.success) {
					transferred = true;
				} else {
					error.textContent = res.error || '譲渡に失敗しました';
					error.hidden = false;
				}
			} catch (e) {
				error.textContent = '譲渡に失敗しました';
				error.hidden = false;
			}
		}, '処理中...');
		if (!transferred) return;
		closeModal();
		showToast('予約を譲渡しました');
		await clearScheduleDeviceCache();
		if (typeof onDone === 'function') onDone();
	});

	showModal('予約を譲る', body);
	updatePreview();
}

// 委託は同じ部屋・同じ日に後の予約がある場合だけ選べる
function showKeyReturnForm(event, onDone) {
	const body = document.createElement('div');
	body.className = 'transfer-form key-return-form';
	const summary = document.createElement('p');
	summary.className = 'transfer-summary';
	summary.textContent = `${getScheduleEventPlaceName(event)} ${event.startTime}-${event.endTime} ${event.title}`;

	const choices = document.createElement('div');
	choices.className = 'key-return-choices';
	const radioName = `key-status-${Date.now()}`;
	const createChoice = (value, labelText, disabled) => {
		const label = document.createElement('label');
		label.className = 'key-return-choice';
		const input = document.createElement('input');
		input.type = 'radio';
		input.name = radioName;
		input.value = value;
		input.disabled = disabled;
		label.append(input, document.createTextNode(labelText));
		choices.appendChild(label);
		return input;
	};
	const returnedInput = createChoice('returned', '返却', false);
	const entrustedInput = createChoice('entrusted', '委託（次の予約の人に渡す）', !event.canEntrust);
	(event.keyStatus === 'entrusted' && event.canEntrust ? entrustedInput : returnedInput).checked = true;

	const note = document.createElement('p');
	note.className = 'key-return-note';
	note.textContent = '同じ部屋で後に予約がないため、委託は選べません';
	note.hidden = Boolean(event.canEntrust);

	const group = document.createElement('div');
	group.className = 'form-group';
	const nameLabel = document.createElement('label');
	nameLabel.className = 'form-label';
	const nameText = document.createElement('span');
	const nameInput = document.createElement('input');
	nameInput.type = 'text';
	nameInput.className = 'form-control';
	nameInput.maxLength = 50;
	nameInput.placeholder = '例: 肥後';
	nameInput.value = event.keyName || '';
	nameLabel.append(nameText, nameInput);
	group.appendChild(nameLabel);
	const updateNameLabel = () => {
		nameText.textContent = entrustedInput.checked ? '鍵を渡した相手の氏名' : '返却した人の氏名';
	};
	[returnedInput, entrustedInput].forEach((input) => input.addEventListener('change', updateNameLabel));
	updateNameLabel();

	const error = document.createElement('div');
	error.className = 'booking-form-error';
	error.hidden = true;
	const actions = document.createElement('div');
	actions.className = 'transfer-actions';
	const cancelBtn = document.createElement('button');
	cancelBtn.type = 'button';
	cancelBtn.className = 'btn';
	cancelBtn.textContent = 'キャンセル';
	cancelBtn.addEventListener('click', closeModal);
	const submitBtn = document.createElement('button');
	submitBtn.type = 'button';
	submitBtn.className = 'btn btn-primary';
	submitBtn.textContent = '登録';
	actions.append(cancelBtn, submitBtn);
	body.append(summary, choices, note, group, error, actions);

	submitBtn.addEventListener('click', async () => {
		const name = nameInput.value.trim();
		if (!name) {
			error.textContent = '氏名を入力してください';
			error.hidden = false;
			return;
		}
		const status = entrustedInput.checked ? 'entrusted' : 'returned';
		let saved = false;
		await withButtonLoading(submitBtn, async () => {
			try {
				const res = await callGasApi('setKeyReturn', { eventId: event.id, status, name });
				if (res.success) {
					saved = true;
				} else {
					error.textContent = res.error || '登録に失敗しました';
					error.hidden = false;
				}
			} catch (e) {
				error.textContent = '登録に失敗しました';
				error.hidden = false;
			}
		}, '処理中...');
		if (!saved) return;
		closeModal();
		showToast(status === 'entrusted' ? '鍵の委託を登録しました' : '鍵の返却を登録しました');
		await clearScheduleDeviceCache();
		if (typeof onDone === 'function') onDone();
	});

	showModal('鍵の状態を登録', body);
}
