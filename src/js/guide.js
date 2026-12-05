/**
 * 利用ガイド (guide/index.html)
 * 本文はGASが権限に応じて返す。ポータルからはリンクしない
 */

// 画面幅より広い表は、表だけを横スクロールできるように包む
function wrapGuideTables(content) {
	content.querySelectorAll('table').forEach((table) => {
		const wrapper = document.createElement('div');
		wrapper.className = 'table-scroll';
		if ((table.rows[0]?.cells.length || 0) >= 5) table.classList.add('is-wide');
		table.before(wrapper);
		wrapper.appendChild(table);
	});
}

function buildGuideToc(content) {
	const list = document.getElementById('guide-toc-list');
	let items = null;
	content.querySelectorAll('.part, .chapter h2').forEach((el) => {
		if (el.classList.contains('part')) {
			const heading = document.createElement('div');
			heading.className = 'toc-part';
			heading.textContent = `${el.querySelector('.part-no')?.textContent || ''}　${el.querySelector('h1')?.textContent || ''}`;
			items = document.createElement('ul');
			list.append(heading, items);
			return;
		}
		if (!items) {
			items = document.createElement('ul');
			list.appendChild(items);
		}
		const item = document.createElement('li');
		item.textContent = el.textContent;
		items.appendChild(item);
	});
	document.getElementById('guide-toc').hidden = false;
}

document.addEventListener('DOMContentLoaded', async () => {
	const status = document.getElementById('guide-status');
	if (!await requirePageAuthentication()) {
		status.textContent = 'ログインが必要です。ログイン後、もう一度このURLを開いてください';
		return;
	}
	status.textContent = 'ガイドを読み込んでいます...';
	try {
		const res = await callGasApi('getGuide');
		if (!res.success) throw new Error(res.error);
		const content = document.getElementById('guide-content');
		// GASのプロジェクト内に置いたガイド本文だけを表示する（利用者の入力は含まない）
		content.innerHTML = res.html;
		wrapGuideTables(content);
		buildGuideToc(content);
		status.remove();
	} catch (error) {
		status.textContent = 'ガイドを読み込めませんでした。時間をおいて再読み込みしてください';
	}
});
