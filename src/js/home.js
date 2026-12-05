initCommonLayout('home');

let homeScheduleController = null;
let noticeRequestId = 0;
let homeDataLoaded = false;

function renderHomeView() {
	const loginSec = document.getElementById('login-section');
	const mainSec = document.getElementById('main-section');
	if (!loginSec || !mainSec) return;

	if (checkUserLogin()) {
		loginSec.style.display = 'none';
		mainSec.style.display = 'flex';
		initPageTour('home');
		if (!homeDataLoaded) {
			homeDataLoaded = true;
			calcNextMeeting();
			loadHomeDataInOrder();
			renderRoleTermNotice();
			showRoleTermPopup();
		}
	} else if (!getCurrentIdToken()) {
		loginSec.style.display = 'block';
		mainSec.style.display = 'none';
		setLoginStatus('Googleログインをお待ちください。');
	}
}

document.addEventListener('DOMContentLoaded', async () => {
	let hasAuthenticatedSession = false;
	// 同じタブで10分以内に確認済みなら、ホームに戻るたびにGASへ確認しない
	if (checkUserLogin() && isSessionRecentlyVerified()) {
		hasAuthenticatedSession = true;
	} else {
		const checkingMessage = hasLoginHistory() ? ACCOUNT_CHECKING_MESSAGE : 'ログイン状態を確認しています...';
		setLoginStatus(checkingMessage, 'loading');
		showProgressIndicator(checkingMessage);
		try {
			if (await getFirebaseUser()) {
				showProgressIndicator(ACCOUNT_CHECKING_MESSAGE);
				hasAuthenticatedSession = await verifySessionWithGas();
				if (!hasAuthenticatedSession) {
					showProgressIndicator(ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
					setLoginStatus(`${ACCOUNT_CHECK_FAILED_MESSAGE}。もう一度ログインしてください。`, 'error');
				}
			} else {
				hideProgressIndicator();
			}
		} catch (error) {
			showProgressIndicator(ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
			setLoginStatus(`${ACCOUNT_CHECK_FAILED_MESSAGE}。もう一度ログインしてください。`, 'error');
		}
	}
	if (hasAuthenticatedSession) hideProgressIndicator();
	initializeGoogleLogin(hasAuthenticatedSession);

	renderHomeView();
});
window.addEventListener('pageshow', renderHomeView);

async function loadHomeDataInOrder() {
	fetchNotices();
	setTimeout(() => initializeHomeScheduleCalendar(), 500);
}

function initializeGoogleLogin(hasAuthenticatedSession = false) {
	const buttonContainer = document.getElementById('google-login-button');
	if (!buttonContainer) return;
	if (!buttonContainer.querySelector('button')) {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'btn btn-primary';
		button.textContent = 'Googleでログイン';
		button.addEventListener('click', handleGoogleLoginClick);
		buttonContainer.appendChild(button);
	}
	if (!hasAuthenticatedSession) setLoginStatus('Googleアカウントでログインしてください。');
}

async function handleGoogleLoginClick(event) {
	const button = event.currentTarget;
	const originalText = button.textContent;
	button.disabled = true;
	button.textContent = 'ログイン中...';
	setLoginStatus('Googleのログイン画面でアカウントを選んでください...', 'loading');
	try {
		const idToken = await signInWithFirebaseGoogle();
		showProgressIndicator(ACCOUNT_CHECKING_MESSAGE);
		await handleGoogleCredential({ credential: idToken });
	} catch (error) {
		const message = getFirebaseLoginErrorMessage(error);
		hideProgressIndicator();
		setLoginStatus(message, 'error');
		showToast(message, 'error');
	} finally {
		button.disabled = false;
		button.textContent = originalText;
	}
}

function setLoginStatus(message, type = '') {
	const status = document.getElementById('login-status');
	if (!status) return;
	status.textContent = message;
	status.className = `login-status${type ? ` is-${type}` : ''}`;
}

async function handleGoogleCredential(response) {
	if (!response || !response.credential) {
		setLoginStatus('Google認証に失敗しました。', 'error');
		showToast('Google認証に失敗しました', 'error');
		return;
	}

	setLoginStatus('認証情報を確認しています...', 'loading');
	setCurrentIdToken(response.credential);
	try {
		const result = await callGasApi('authenticateGoogle', { idToken: response.credential });
		if (result.status === 'authenticated') {
			hideProgressIndicator();
			setLoginStatus('認証に成功しました。画面を準備しています...', 'success');
			applyAuthenticatedUser(result.user);
			showToast('ログインしました');
			renderHomeView();
			return;
		}
		if (result.status === 'unregistered') {
			showProgressIndicator('アカウント登録画面へ移動しています...');
			setLoginStatus('アカウントが未登録のため、登録画面へ移動します...', 'loading');
			window.location.assign('signup/');
			return;
		}
		clearCurrentIdToken();
		signOutFirebase();
		showProgressIndicator(ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
		setLoginStatus(result.error || ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
		showToast(result.error || ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
	} catch (error) {
		clearCurrentIdToken();
		showProgressIndicator(ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
		setLoginStatus(`${ACCOUNT_CHECK_FAILED_MESSAGE}。通信状態を確認してもう一度お試しください。`, 'error');
		showToast(ACCOUNT_CHECK_FAILED_MESSAGE, 'error');
	}
}

function calcNextMeeting() {
	const today = new Date();
	let targetDate = null;

	for (let monthOffset = 0; monthOffset < 3; monthOffset++) {
		let year = today.getFullYear();
		let month = today.getMonth() + monthOffset;
		let tuesdayCount = 0;

		for (let day = 1; day <= 31; day++) {
			let checkDate = new Date(year, month, day);
			if (checkDate.getMonth() !== (month % 12)) break;
			if (checkDate.getDay() === 2) {
				tuesdayCount++;
				if (tuesdayCount === 2) {
					if (checkDate >= new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
						targetDate = checkDate;
						break;
					}
				}
			}
		}
		if (targetDate) break;
	}

	if (targetDate) {
		const str = `${targetDate.getMonth() + 1}/${targetDate.getDate()}(火) 18:30〜`;
		document.getElementById('next-meeting-text').textContent = str;
	}
}

async function initializeHomeScheduleCalendar() {
	const host = document.querySelector('#main-section [data-schedule-calendar]');
	if (!host) return;
	try {
		if (homeScheduleController) {
			await homeScheduleController.refresh();
			return;
		}
		homeScheduleController = await initScheduleCalendar({
			host,
			defaultView: 'day',
			loadEvents: fetchScheduleEventsFromGas,
			createEventElement: createHomeScheduleEvent
		});
	} catch (error) {
		console.warn('[カレンダー初期化失敗]', error);
		host.textContent = '';
		const message = document.createElement('div');
		message.className = 'schedule-message schedule-message-error';
		message.textContent = 'カレンダーを読み込めませんでした。';
		const retry = document.createElement('button');
		retry.type = 'button';
		retry.className = 'btn btn-primary';
		retry.textContent = '再読み込み';
		retry.addEventListener('click', initializeHomeScheduleCalendar);
		message.appendChild(retry);
		host.appendChild(message);
	}
}

function createHomeScheduleEvent(event, isAllDay) {
	const element = createScheduleEventBlock(event, isAllDay);
	element.addEventListener('click', () => {
		const options = {};
		if (isScheduleEventEditable(event)) {
			options.onEdit = (target) => {
				window.location.href = `booking/?edit=${encodeURIComponent(target.id)}&date=${String(target.start).slice(0, 10)}`;
			};
			if (isScheduleEventNotEnded(event)) options.onTransfer = (target) => showTransferForm(target, () => homeScheduleController?.refresh(true));
		}
		if (event.requiresKey) options.onKeyReturn = (target) => showKeyReturnForm(target, () => homeScheduleController?.refresh(true));
		showScheduleEventDetail(event, options);
	});
	return element;
}

/* ===== 役職の任期（幹部・Higopelive!!） ===== */

const ROLE_TERM_SNOOZE_MS = 24 * 60 * 60 * 1000;
const KANBU_USERS_URL = 'role/kanbu/?tab=users';

function formatRoleTermDate(value) {
	return String(value || '').replace(/-/g, '/');
}

function getRoleTermSnoozeKey(role, term) {
	return `higopella_role_term_snooze:${role}:${term.expiresAt}`;
}

function isRoleTermSnoozed(role, term) {
	const at = Number(localStorage.getItem(getRoleTermSnoozeKey(role, term)));
	return Number.isFinite(at) && Date.now() - at < ROLE_TERM_SNOOZE_MS;
}

function getHeldRoleTerm(role) {
	return getUserRoles().indexOf(role) !== -1 ? getUserRoleTerms()[role] || null : null;
}

// 幹部になって12ヶ月を過ぎたら、ホーム上部に後任登録のお知らせを出す
function renderRoleTermNotice() {
	document.getElementById('role-term-notice')?.remove();
	const term = getHeldRoleTerm('kanbu');
	if (!term || !term.successorNotice) return;
	const section = document.createElement('section');
	section.id = 'role-term-notice';
	section.className = 'card role-term-notice';
	const text = document.createElement('p');
	text.className = 'role-term-notice-text';
	text.textContent = `次の幹部を登録してください（幹部の任期満了日: ${formatRoleTermDate(term.expiresAt)}${term.extensionRequested ? '・延長申請中' : ''}）`;
	const link = document.createElement('a');
	link.className = 'btn btn-primary role-term-notice-link';
	link.href = KANBU_USERS_URL;
	link.textContent = 'ユーザー管理へ';
	section.append(text, link);
	document.getElementById('main-section')?.prepend(section);
}

// 満了2ヶ月前から、ホームを開いたときに任期のポップアップを出す（「あとで」で1日表示しない）
function showRoleTermPopup() {
	if (document.getElementById('app-modal-overlay')) return;
	const kanbu = getHeldRoleTerm('kanbu');
	if (kanbu && kanbu.expiringSoon && !kanbu.extensionRequested && !isRoleTermSnoozed('kanbu', kanbu)) {
		openRoleTermPopup('kanbu', kanbu);
		return;
	}
	const live = getHeldRoleTerm('higopelive');
	if (live && live.expiringSoon && !isRoleTermSnoozed('higopelive', live)) openRoleTermPopup('higopelive', live);
}

function openRoleTermPopup(role, term) {
	const isKanbu = role === 'kanbu';
	let handled = false;
	const body = document.createElement('div');
	body.className = 'role-term-popup';
	const message = document.createElement('p');
	message.className = 'user-confirm-message';
	message.textContent = isKanbu
		? `幹部の任期満了日は${formatRoleTermDate(term.expiresAt)}です。満了日になると幹部の権限がなくなります。\n後任の幹部を登録してください。`
		: `Higopelive!!の任期満了日は${formatRoleTermDate(term.expiresAt)}です。続ける場合は延長してください。`;
	body.appendChild(message);
	const actions = document.createElement('div');
	actions.className = 'role-term-popup-actions';
	const addAction = (text, className, onClick) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = `btn ${className}`;
		button.textContent = text;
		button.addEventListener('click', async () => {
			handled = true;
			const done = await onClick();
			if (done === false) openRoleTermPopup(role, term);
		});
		actions.appendChild(button);
	};
	const snooze = () => localStorage.setItem(getRoleTermSnoozeKey(role, term), String(Date.now()));
	if (isKanbu) {
		addAction('ユーザー管理で後任を登録する', 'btn-primary', () => {
			snooze();
			window.location.href = KANBU_USERS_URL;
		});
		addAction('延長を申請', '', () => requestOwnRoleExtension(role, term));
	} else {
		addAction('延長', 'btn-primary', () => requestOwnRoleExtension(role, term));
	}
	addAction('辞退', 'role-term-decline-btn', () => declineOwnRole(role));
	addAction('あとで', '', () => {
		snooze();
		closeModal();
	});
	body.appendChild(actions);
	showModal(isKanbu ? '幹部の任期について' : 'Higopelive!!の任期について', body, {
		onClose: () => {
			if (!handled) snooze();
		}
	});
}

// 幹部は承認待ちになり、Higopelive!!はその場で延長される。キャンセル時はfalseを返してポップアップに戻す
async function requestOwnRoleExtension(role, term) {
	const isKanbu = role === 'kanbu';
	const nextDate = formatRoleTermDate(addMonthsToTermDate(term.expiresAt, isKanbu ? 6 : 24));
	const confirmed = await showStepConfirm({
		title: isKanbu ? '任期延長の申請' : '任期の延長',
		message: isKanbu
			? `幹部の任期を6ヶ月延長するよう申請します。\nほかの幹部または管理者が承認すると、任期満了日が${nextDate}になります。`
			: `任期を2年延長します。\n新しい任期満了日: ${nextDate}`,
		confirmText: isKanbu ? '申請する' : '確定',
		confirmClass: 'btn-primary',
		delayMs: 0
	});
	if (!confirmed) return false;
	showProgressIndicator('処理しています...');
	try {
		const res = await callGasApi('requestRoleExtension', { role });
		hideProgressIndicator();
		if (!res.success) {
			showToast(res.error || '処理に失敗しました', 'error');
			return true;
		}
		setUserRoleTerms(res.roleTerms);
		renderRoleTermNotice();
		showToast(isKanbu ? '延長を申請しました。承認をお待ちください' : `任期を${nextDate}まで延長しました`);
	} catch (e) {
		hideProgressIndicator();
		showToast('処理に失敗しました', 'error');
	}
	return true;
}

async function declineOwnRole(role) {
	let confirmed;
	if (role === 'kanbu') {
		showProgressIndicator('幹部の一覧を確認しています...');
		let otherKanbu = [];
		try {
			const res = await callGasApi('getMyRoleTerms');
			hideProgressIndicator();
			if (!res.success) {
				showToast(res.error || '確認に失敗しました', 'error');
				return true;
			}
			otherKanbu = res.otherKanbu || [];
		} catch (e) {
			hideProgressIndicator();
			showToast('確認に失敗しました', 'error');
			return true;
		}
		confirmed = await confirmKanbuRemoval({
			targetLabel: 'あなた',
			otherKanbu,
			onSuccessorLink: () => { window.location.href = KANBU_USERS_URL; },
			finalText: '辞退する'
		});
	} else {
		confirmed = await showStepConfirm({
			title: 'Higopelive!!の辞退',
			message: 'Higopelive!!の権限がなくなり、ライブの管理ができなくなります。辞退しますか？',
			confirmText: '辞退する',
			confirmFirst: true
		});
	}
	if (!confirmed) return false;
	showProgressIndicator('処理しています...');
	try {
		const res = await callGasApi('declineRole', { role });
		hideProgressIndicator();
		if (!res.success) {
			showToast(res.error || '辞退に失敗しました', 'error');
			return true;
		}
		setUserRoles(res.roles);
		const terms = getUserRoleTerms();
		delete terms[role];
		setUserRoleTerms(terms);
		renderRoleTermNotice();
		showToast('辞退しました');
	} catch (e) {
		hideProgressIndicator();
		showToast('辞退に失敗しました', 'error');
	}
	return true;
}

function renderNoticeText(text) {
	const wrapper = document.createElement('div');
	wrapper.className = 'notice-body';
	const str = String(text ?? '');
	const pattern = /\[\[(.*?)\]\]|~~(.*?)~~/g;
	let lastIndex = 0;
	let match;
	while ((match = pattern.exec(str)) !== null) {
		if (match.index > lastIndex) {
			wrapper.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
		}
		const span = document.createElement('span');
		if (match[1] !== undefined) {
			span.className = 'highlight';
			span.textContent = match[1];
		} else {
			span.className = 'notice-strikethrough';
			span.textContent = match[2];
		}
		wrapper.appendChild(span);
		lastIndex = pattern.lastIndex;
	}
	if (lastIndex < str.length) {
		wrapper.appendChild(document.createTextNode(str.slice(lastIndex)));
	}
	return wrapper;
}

async function fetchNotices() {
	const container = document.getElementById('notice-container');
	const requestId = ++noticeRequestId;
	const cached = await readNoticeDeviceCache();
	if (requestId !== noticeRequestId) return;
	if (cached && cached.version === NOTICE_DEVICE_CACHE_VERSION && Array.isArray(cached.notices)) {
		renderNotices(cached.notices, container);
		if (Date.now() - Number(cached.fetchedAt || 0) < NOTICE_DEVICE_CACHE_TTL_MS) return;
	}
	try {
		const res = await withNoticeRefreshTimeout(callGasApi('getNotice'));
		if (requestId !== noticeRequestId) return;
		if (!res.success) throw new Error(res.error || 'お知らせの取得に失敗しました');
		await writeNoticeDeviceCache(res.notices || [], requestId);
		renderNotices(res.notices || [], container);
	} catch (e) {
		if (requestId !== noticeRequestId) return;
		if (cached && cached.version === NOTICE_DEVICE_CACHE_VERSION) return;
		container.textContent = '';
		const error = document.createElement('div');
		error.className = 'notice-message notice-message-error';
		error.textContent = 'お知らせの取得に失敗しました。再読み込みしてください。';
		container.appendChild(error);
	}
}

function renderNotices(notices, container) {
	container.textContent = '';
	if (notices.length === 0) {
		const empty = document.createElement('div');
		empty.className = 'notice-message';
		empty.textContent = '現在お知らせはありません。';
		container.appendChild(empty);
		return;
	}
	notices.forEach((item) => {
			const notice = document.createElement('div');
			notice.className = `notice-item${item.isPinned ? ' is-pinned' : ''}`;
			const header = document.createElement('div');
			header.className = 'notice-header';
			if (item.isPinned) {
				const pinTag = document.createElement('span');
				pinTag.className = 'notice-pin-tag';
				pinTag.textContent = '[固定]';
				header.appendChild(pinTag);
			}
			const time = document.createElement('span');
			time.textContent = String(item.time ?? '').replace(/:\d{2}$/, '');
			header.appendChild(time);
			const body = renderNoticeText(item.text);
			notice.appendChild(header);
			notice.appendChild(body);
			container.appendChild(notice);
	});
}
