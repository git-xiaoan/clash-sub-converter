/**
 * ③ 分组表格：筛选、搜索、开关、删除、分页，以及顶部的重置 / 恢复已删除
 *
 * 分组清单由服务端算出来（出厂目录 - 已删除），前端不做合并。
 * 删除只把 key 记进 state.removedGroups，保存时随请求一起送上去。
 *
 * 表格每页只渲染 view.size 行；操作按钮带 data-idx（state.groups 下标），
 * 不是当前页下标 —— 否则翻页后编辑会改错分组。
 *
 * view.size 由窗口高度算出（表格区铺满剩余高度），窗口尺寸变化或切回本页时重算。
 */
(function (CP) {
	'use strict';

	var state = CP.state;
	var view = CP.view;

	/** 表格行高兜底值（首屏还没有行可量时用） */
	var FALLBACK_ROW_H = 38;
	/** 每页至少渲染的行数，避免极矮窗口下只剩一行 */
	var MIN_ROWS = 3;

	// ===================== 筛选与分页 =====================

	function filteredGroups() {
		var list = state.groups.slice();
		var q = view.search.trim().toLowerCase();
		if (q) {
			list = list.filter(function (g) {
				return (
					String(g.name).toLowerCase().indexOf(q) >= 0 ||
					String(g.key).toLowerCase().indexOf(q) >= 0
				);
			});
		}
		if (view.filter === 'enabled') list = list.filter(g => g.enabled);
		else if (view.filter === 'disabled') list = list.filter(g => !g.enabled);
		else if (view.filter === 'customized') list = list.filter(g => g.customized);
		return list;
	}

	/**
	 * 当前窗口能容纳的行数（不含表头）。
	 *
	 * 返回 0 表示页面未显示或无法测量（隐藏时尺寸不可信），调用方保持原值。
	 */
	function rowsFit(wrap) {
		if (!wrap || wrap.offsetParent === null) return 0;
		if (!window.innerHeight) return 0;

		var card = wrap.parentElement;
		var pageWrap = card && card.parentElement ? card.parentElement.parentElement : null;
		var pager = card ? card.querySelector('.pager') : null;
		var thead = wrap.querySelector('thead');
		var row = wrap.querySelector('tbody tr');

		// 换算成文档坐标：页面可能处于滚动状态，直接拿视口坐标会算错
		var topDoc = wrap.getBoundingClientRect().top + (window.scrollY || 0);
		var styleOf = function (el) {
			if (!el || typeof getComputedStyle !== 'function') return 0;
			var cs = getComputedStyle(el);
			return (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.marginBottom) || 0);
		};
		var reserved = (pager ? pager.offsetHeight : 0) + styleOf(card) + styleOf(pageWrap);

		var avail = window.innerHeight - topDoc - reserved;
		var headH = thead ? thead.offsetHeight : 0;
		var rowH = row && row.offsetHeight > 0 ? row.offsetHeight : FALLBACK_ROW_H;

		return Math.max(MIN_ROWS, Math.floor((avail - headH) / rowH));
	}

	// ===================== 渲染 =====================

	function renderNavCount() {
		var enabled = state.groups.filter(function (g) {
			return g.enabled;
		}).length;
		var el = CP.$('navGroupCount');
		if (el) el.textContent = enabled + '/' + state.groups.length;
	}

	function renderRow(g) {
		var idx = state.groups.indexOf(g);
		var badges = '';
		if (g.custom) badges += '<span class="tag blue">自建</span> ';
		if (g.customized) badges += '<span class="tag green">自定义规则</span> ';
		if (!g.enabled) badges += '<span class="tag gray">已禁用</span>';

		return (
			'<tr>' +
			'<td>' +
			'<label class="switch"><input type="checkbox" data-idx="' +
			idx +
			'"' +
			(g.enabled ? ' checked' : '') +
			(g.locked ? ' disabled' : '') +
			'><span></span></label>' +
			'</td>' +
			'<td class="group-name">' +
			CP.esc(g.name) +
			(g.locked ? '<span class="lock" title="内置分组，不可改名或删除">🔒</span>' : '') +
			'<span class="key"> ' +
			CP.esc(g.key) +
			'</span>' +
			'</td>' +
			'<td><span class="tag gray">' +
			CP.esc(g.type) +
			'</span></td>' +
			'<td><span class="mono">' +
			CP.esc(g.defaultProxy || (g.type === 'select' ? '—' : '自动测速')) +
			'</span></td>' +
			'<td class="mono">' +
			(g.kind === 'rule' ? g.ruleCount : '—') +
			(g.kind === 'rule' && badges ? ' ' + badges : '') +
			'</td>' +
			'<td>' +
			'<div class="actions">' +
			'<button class="btn btn-outline btn-sm" data-edit="' +
			idx +
			'">编辑</button>' +
			(g.locked
				? ''
				: '<button class="btn btn-danger btn-sm" data-del="' + idx + '">删除</button>') +
			'</div>' +
			'</td>' +
			'</tr>'
		);
	}

	function renderPager(pages) {
		CP.$('prevPage').disabled = view.page <= 1;
		CP.$('nextPage').disabled = view.page >= pages;

		var nums = [];
		var from = Math.max(1, view.page - 2);
		var to = Math.min(pages, from + 4);
		from = Math.max(1, to - 4);
		for (var i = from; i <= to; i++) nums.push(i);

		CP.$('pageNums').innerHTML = nums
			.map(function (n) {
				return (
					'<button class="page-btn' +
					(n === view.page ? ' active' : '') +
					'" data-page="' +
					n +
					'">' +
					n +
					'</button>'
				);
			})
			.join('');
	}

	/** 按当前 view.page / view.size 渲染表格行与分页器 */
	function paint(tbody) {
		var list = filteredGroups();
		var pages = Math.max(1, Math.ceil(list.length / view.size));
		if (view.page > pages) view.page = pages;
		var start = (view.page - 1) * view.size;

		tbody.innerHTML = list
			.slice(start, start + view.size)
			.map(renderRow)
			.join('');
		CP.$('groupEmpty').hidden = list.length > 0;

		var enabled = state.groups.filter(function (g) {
			return g.enabled;
		}).length;
		CP.$('pagerInfo').textContent =
			'共 ' +
			state.groups.length +
			' 个分组（已启用 ' +
			enabled +
			'）' +
			(view.search || view.filter !== 'all' ? ' · 筛选出 ' + list.length + ' 个' : '');

		renderPager(pages);
		renderNavCount();
		renderRemoved();
	}

	function render() {
		var tbody = CP.$('groupRows');
		if (!tbody) return;

		var wrap = typeof tbody.closest === 'function' ? tbody.closest('.table-wrap') : null;

		var fit = rowsFit(wrap);
		if (fit) view.size = fit;
		paint(tbody);

		// 首屏 tbody 为空时按兜底行高估算，渲染后有了真实行高再校正一次
		fit = rowsFit(wrap);
		if (fit && fit !== view.size) {
			view.size = fit;
			paint(tbody);
		}
	}

	// ===================== 表格操作 =====================

	function toggleGroup(idx, enabled) {
		var g = state.groups[idx];
		if (!g) return;
		g.enabled = enabled;
		renderNavCount();
		CP.scheduleSave();
	}

	function deleteGroup(idx) {
		var g = state.groups[idx];
		if (!g || g.locked) return;

		// 自定义分组是真删（从 custom 列表里消失）；内置分组记进 removed 以便恢复
		var tip = g.custom
			? '删除自定义分组「' + g.name + '」？\n\n该分组与它的规则会一并删除，不可恢复。'
			: '删除分组「' +
				g.name +
				'」？\n\n删除后该分组' +
				(g.kind === 'rule' ? '与它的 ' + g.ruleCount + ' 条分流规则' : '') +
				'都不会生成。\n之后可在「已删除的分组」里恢复。';
		if (!confirm(tip)) return;

		state.groups.splice(idx, 1);
		if (!g.custom) state.removedGroups.push({ key: g.key, name: g.name });
		CP.renderAll();
		CP.scheduleSave();
	}

	function gotoPage(delta) {
		view.page = Math.max(1, view.page + delta);
		render();
	}

	function goPage(n) {
		view.page = n;
		render();
	}

	function onSearch() {
		view.search = CP.$('groupSearch').value;
		view.page = 1;
		render();
	}

	function onFilter() {
		view.filter = CP.$('groupFilter').value;
		view.page = 1;
		render();
	}

	// ===================== 顶部操作 =====================

	function resetAll() {
		if (!confirm('恢复默认配置？\n\n当前所有分组开关、规则修改、过滤设置都会被丢弃。')) return;
		CP.api('/api/config/reset', { method: 'POST' })
			.then(function (res) {
				CP.applyConfig(res.config);
				CP.renderAll();
				CP.setSaveState('ok', '已恢复默认');
				CP.toast('已恢复出厂配置', 'ok');
			})
			.catch(function (err) {
				CP.toast('恢复失败：' + err.message, 'err');
			});
	}

	/**
	 * 恢复已删除的分组。不传 keys 表示全部恢复。
	 * 服务端把 key 从 removed 列表里摘掉，分组就按出厂位置重新出现在清单里。
	 */
	function restoreGroups(keys) {
		CP.api('/api/config/restore', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(keys ? { keys: keys } : {}),
		})
			.then(function (res) {
				CP.applyConfig(res.config);
				CP.renderAll();
				if (res.restored && res.restored.length) {
					CP.setSaveState('ok', '已恢复');
					CP.toast('已恢复 ' + res.restored.length + ' 个分组', 'ok');
				} else {
					CP.toast('没有需要恢复的分组');
				}
			})
			.catch(function (err) {
				CP.toast('恢复失败：' + err.message, 'err');
			});
	}

	/** 已删除分组提示条：只在有删除记录时出现 */
	function renderRemoved() {
		var bar = CP.$('removedBar');
		if (!bar) return;

		var list = state.removedGroups || [];
		bar.hidden = list.length === 0;
		var chips = CP.$('removedChips');
		if (!chips) return;

		chips.innerHTML = list
			.map(function (g) {
				return (
					'<span class="removed-chip">' +
					CP.esc(g.name) +
					'<button type="button" data-restore="' +
					CP.esc(g.key) +
					'" title="恢复">↺</button>' +
					'</span>'
				);
			})
			.join('');
	}

	// ===================== 初始化 =====================

	function init() {
		var tbody = CP.$('groupRows');
		if (tbody) {
			tbody.addEventListener('change', function (e) {
				var cb = e.target.closest('input[type=checkbox][data-idx]');
				if (cb) toggleGroup(Number(cb.getAttribute('data-idx')), cb.checked);
			});
			tbody.addEventListener('click', function (e) {
				var edit = e.target.closest('[data-edit]');
				if (edit) return CP.editor.open(Number(edit.getAttribute('data-edit')));
				var del = e.target.closest('[data-del]');
				if (del) deleteGroup(Number(del.getAttribute('data-del')));
			});
		}
		var nums = CP.$('pageNums');
		if (nums) {
			nums.addEventListener('click', function (e) {
				var btn = e.target.closest('[data-page]');
				if (btn) goPage(Number(btn.getAttribute('data-page')));
			});
		}
		var chips = CP.$('removedChips');
		if (chips) {
			chips.addEventListener('click', function (e) {
				var btn = e.target.closest('[data-restore]');
				if (btn) restoreGroups([btn.getAttribute('data-restore')]);
			});
		}

		// 窗口尺寸变化后每页行数跟着变，防抖合并连续拖动
		if (window.addEventListener) {
			var resizeTimer = null;
			window.addEventListener('resize', function () {
				clearTimeout(resizeTimer);
				resizeTimer = setTimeout(render, 120);
			});
		}

		CP.onRender(render);
	}

	CP.groups = {
		init: init,
		render: render,
		resetAll: resetAll,
		restoreGroups: restoreGroups,
		onSearch: onSearch,
		onFilter: onFilter,
		gotoPage: gotoPage,
	};
})(window.CP);
