<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, triggerRef, watch } from 'vue';
import { ClipboardList } from 'lucide-vue-next';
import { fetchProblemList } from '@/service/api/screen/screen';

interface ProblemItem {
  problem_type: 'overdue_maintain' | 'urgent_repair';
  biz_id: number;
  title: string;
  elevator_id: number;
  elevator_name: string;
  elevator_number: string;
  village_name: string;
  status: number;
  status_text: string;
  is_tiring: number;
  happen_time: string;
  maintainer_name: string;
}

const PAGE_SIZE = 10; // 每页请求条数
const WINDOW_ROWS = 15; // 内存保留最大条数，避免 DOM 过多
const FILL_ROWS = 5; // 超过此条数才开启滚动
const MAX_PAGES = 30; // 最多请求页数，防止无限加载

// 🎯 在这里调整速度：每秒滚动的像素。例如 15 表示每秒慢慢滚 15 像素。
const PIXELS_PER_SECOND = 15;

const list = shallowRef<ProblemItem[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);
const page = shallowRef(1);
const hasMore = shallowRef(true);

/** 当前筛选的状态，空字符串 = 全部 */
const filterStatus = ref('');

let destroyed = false;

const statusColorMap: Record<string, string> = {
  待接警: 'orange',
  待处理: 'blue',
  处理中: 'cyan',
  已完成: 'green',
  已关闭: 'green'
};
const getStatusColor = (text: string) => statusColorMap[text] ?? 'blue';

const formatTime = (t: string) => {
  if (!t) return '';
  const d = new Date(t.replace(/-/g, '/'));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 可选状态：从当前列表里去重，保持稳定顺序 */
const statusOptions = computed(() => {
  const set = new Set<string>();
  list.value.forEach(item => {
    if (item.status_text) set.add(item.status_text);
  });
  return Array.from(set);
});

/** 筛选后的列表，用于渲染和滚动计算 */
const filteredList = computed(() => {
  if (!filterStatus.value) return list.value;
  return list.value.filter(item => item.status_text === filterStatus.value);
});

/** 是否滚动：超过 FILL_ROWS 才滚 */
const shouldScroll = computed(() => filteredList.value.length > FILL_ROWS);

// ================== 绝对匀速滚动核心逻辑 ==================
const scrollWrapRef = ref<HTMLElement | null>(null);
const scrollInnerRef = ref<HTMLElement | null>(null);

let animationFrameId: number | null = null;
let currentScrollTop = 0;
let isHovering = false;
let lastTime = 0; // 记录上一帧的时间戳

const startScroll = () => {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  lastTime = performance.now();

  const animate = (time: number) => {
    const wrap = scrollWrapRef.value;
    const inner = scrollInnerRef.value;

    // 如果不需要滚动，或者鼠标悬停，或者内容还没渲染出来，就暂停
    if (!wrap || !inner || !shouldScroll.value || isHovering) {
      lastTime = time; // 重置时间，防止悬停恢复时瞬移
      animationFrameId = requestAnimationFrame(animate);
      return;
    }

    // 计算距离上一帧经过了多少秒
    const deltaTime = (time - lastTime) / 1000;
    lastTime = time;

    // 按时间累加滚动距离 (速度 * 时间)，保证 60Hz 和 144Hz 速度完全一致
    currentScrollTop += PIXELS_PER_SECOND * deltaTime;

    // 由于渲染了两份数据，一半的高度就是真实列表的高度
    const maxScroll = inner.clientHeight / 2;

    // 滚动到底部，瞬间归零（因为有两份数据，视觉上是无缝的）
    if (currentScrollTop >= maxScroll) {
      currentScrollTop = 0;
    }

    inner.style.transform = `translateY(-${currentScrollTop}px)`;
    animationFrameId = requestAnimationFrame(animate);
  };

  animationFrameId = requestAnimationFrame(animate);
};

const handleMouseEnter = () => (isHovering = true);
const handleMouseLeave = () => (isHovering = false);

// 当数据变化时，重置滚动位置并重启动画
watch(
  () => [filteredList.value.length, shouldScroll.value],
  () => {
    currentScrollTop = 0;
    if (scrollInnerRef.value) {
      scrollInnerRef.value.style.transform = `translateY(0px)`;
    }
    nextTick(() => startScroll());
  }
);
// ==================================================

/** 追加数据并裁剪到窗口大小 */
const appendList = (newList: ProblemItem[]) => {
  const merged = [...list.value, ...newList];
  list.value = merged.length > WINDOW_ROWS ? merged.slice(merged.length - WINDOW_ROWS) : merged;
  triggerRef(list);
};

/** 请求一页 */
const fetchPage = async (pageNo: number) => {
  if (loading.value || destroyed) return;
  loading.value = true;
  try {
    const res = await fetchProblemList({ type: 'all', page: pageNo, limit: PAGE_SIZE });
    const data = res.data?.data;
    if (!data) return;

    const newList = data.list ?? [];
    if (pageNo === 1) {
      list.value = newList;
      triggerRef(list);
    } else {
      appendList(newList);
    }
    total.value = data.total ?? 0;
    hasMore.value = list.value.length < total.value && newList.length > 0 && pageNo < MAX_PAGES;
  } catch (err) {
    console.error('加载存在问题列表失败', err);
  } finally {
    loading.value = false;
  }
};

/** 首屏补足 */
const ensureFill = async () => {
  let guard = 0;
  while (list.value.length <= FILL_ROWS && hasMore.value && !loading.value && guard < 5) {
    guard += 1;
    page.value += 1;
    // eslint-disable-next-line no-await-in-loop
    await fetchPage(page.value);
  }
};

onMounted(async () => {
  await fetchPage(1);
  await ensureFill();
  nextTick(() => startScroll());
});

const refresh = async () => {
  page.value = 1;
  hasMore.value = true;
  await fetchPage(1);
  await ensureFill();
};

onUnmounted(() => {
  destroyed = true;
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
});

defineExpose({ refresh });
</script>

<template>
  <section class="panel order-panel">
    <div class="panel-title">
      <div class="title-left">
        <span class="title-icon"><ClipboardList :size="16" /></span>
        <strong>存在问题</strong>
        <span class="count-tag">共 {{ total }} 单</span>
      </div>

      <div class="title-right">
        <div v-if="loading" class="loading-tag">加载中…</div>

        <!-- 状态筛选 -->
        <label class="filter-box">
          <select v-model="filterStatus" class="filter-select">
            <option value="">全部状态</option>
            <option v-for="s in statusOptions" :key="s" :value="s">{{ s }}</option>
          </select>
        </label>
      </div>
    </div>
    <div class="panel-rule"></div>

    <div class="order-table">
      <div class="table-head">
        <span>电梯名称</span>
        <span>问题类型</span>
        <span>状态</span>
        <span>发生时间</span>
      </div>

      <!-- 滚动区域 -->
      <div ref="scrollWrapRef" class="scroll-wrap" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave">
        <div ref="scrollInnerRef" class="scroll-inner">
          <!-- 第一份 -->
          <div
            v-for="item in filteredList"
            :key="'a-' + item.problem_type + '-' + item.biz_id"
            v-memo="[item.problem_type, item.biz_id, item.status_text, item.is_tiring]"
            class="table-row"
          >
            <span :title="item.elevator_name">{{ item.elevator_name }}</span>
            <span :title="item.title">
              {{ item.problem_type === 'urgent_repair' ? '急修' : '逾期维保' }}
              <i v-if="item.is_tiring === 1" class="tiring">困人</i>
            </span>
            <span>
              <em class="status" :class="getStatusColor(item.status_text)">
                {{ item.status_text }}
              </em>
            </span>
            <span class="time">{{ formatTime(item.happen_time) }}</span>
          </div>

          <!-- 第二份：无缝滚动用 -->
          <template v-if="shouldScroll">
            <div
              v-for="item in filteredList"
              :key="'b-' + item.problem_type + '-' + item.biz_id"
              v-memo="[item.problem_type, item.biz_id, item.status_text, item.is_tiring]"
              class="table-row"
            >
              <span :title="item.elevator_name">{{ item.elevator_name }}</span>
              <span :title="item.title">
                {{ item.problem_type === 'urgent_repair' ? '急修' : '逾期维保' }}
                <i v-if="item.is_tiring === 1" class="tiring">困人</i>
              </span>
              <span>
                <em class="status" :class="getStatusColor(item.status_text)">
                  {{ item.status_text }}
                </em>
              </span>
              <span class="time">{{ formatTime(item.happen_time) }}</span>
            </div>
          </template>
        </div>

        <div v-if="!filteredList.length && !loading" class="empty">
          {{ filterStatus ? `暂无「${filterStatus}」数据` : '暂无问题数据' }}
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* ================== 全局动态变量 (随视口宽度自动缩放) ================== */
.panel {
  /* 标题字号：最小13px，最大16px，随宽度流式变化 */
  --fs-title: clamp(13px, 1.2vw, 16px);
  /* 表头及正文字号：最小10px，最大12px */
  --fs-body: clamp(10px, 0.9vw, 12px);
  /* 时间字号：稍微小一点 */
  --fs-time: clamp(9.5px, 0.8vw, 11px);
  /* 标签字号 */
  --fs-tag: clamp(9px, 0.8vw, 11px);
  --fs-tiring: clamp(9px, 0.7vw, 10px);

  /* 动态行高与间距 */
  --row-min-h: clamp(28px, 2.5vw, 36px);
  --row-gap: clamp(6px, 0.8vw, 10px);
  --row-pad-x: clamp(4px, 0.6vw, 6px);

  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: clamp(10px, 1.2vw, 16px); /* 面板内边距动态缩放 */
  overflow: hidden;
  border: 1px solid rgba(20, 136, 190, 0.65);
  border-radius: 12px;
  background: linear-gradient(145deg, rgba(9, 25, 48, 0.96), rgba(6, 16, 33, 0.96));
}

/* ================== 标题栏区域 ================== */
.panel-title,
.title-left,
.title-right,
.table-head,
.table-row {
  display: flex;
  align-items: center;
}
.panel-title {
  justify-content: space-between;
  gap: 8px;
}
.title-left {
  gap: clamp(6px, 0.8vw, 9px);
  min-width: 0;
}
.title-left strong {
  font-size: var(--fs-title);
  white-space: nowrap;
}
.title-icon {
  width: clamp(24px, 2.2vw, 29px);
  height: clamp(24px, 2.2vw, 29px);
  display: grid;
  place-items: center;
  color: #16d9ff;
  border-radius: 8px;
  background: #092f59;
}
.count-tag {
  color: #9fb2ca;
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(118, 146, 178, 0.18);
  font-size: var(--fs-count, var(--fs-body));
  white-space: nowrap;
}

/* 头部右侧 */
.title-right {
  gap: 8px;
  flex-shrink: 0;
}
.loading-tag {
  color: #16d9ff;
  font-size: var(--fs-body);
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(22, 217, 255, 0.08);
}

/* 筛选下拉框 */
.filter-box {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.filter-select {
  appearance: none;
  -webkit-appearance: none;
  padding: 3px 22px 3px 8px;
  color: #9fc2e0;
  border: 1px solid rgba(80, 130, 170, 0.5);
  border-radius: 10px;
  background: rgba(15, 35, 60, 0.8);
  font-size: var(--fs-body);
  outline: none;
  cursor: pointer;
  background-image:
    linear-gradient(45deg, transparent 50%, #7ba7cc 50%), linear-gradient(135deg, #7ba7cc 50%, transparent 50%);
  background-position:
    calc(100% - 12px) 50%,
    calc(100% - 8px) 50%;
  background-size:
    4px 4px,
    4px 4px;
  background-repeat: no-repeat;
}
.filter-select:hover,
.filter-select:focus {
  border-color: #16d9ff;
  color: #d8f2ff;
}
.filter-select:focus {
  box-shadow: 0 0 0 2px rgba(22, 217, 255, 0.15);
}
.filter-select option {
  color: #d8f2ff;
  background: #0b2038;
}

.panel-rule {
  height: 1px;
  margin: clamp(6px, 0.8vw, 9px) 0;
  border-top: 1px dashed rgba(146, 179, 213, 0.48);
  flex-shrink: 0;
}

/* ================== 表格区域 ================== */
.order-table {
  color: #6f88a5;
  font-size: var(--fs-body);
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.table-head,
.table-row {
  display: grid;
  /* 调整列宽比例，让“电梯名称”更宽，避免换行 */
  grid-template-columns: 1.6fr 1.2fr 0.9fr 0.9fr;
  gap: var(--row-gap);
  min-width: 0;
}
.table-head {
  padding: 0 var(--row-pad-x) 6px;
  color: #b0c4da;
  font-weight: 700;
  font-size: var(--fs-body);
  letter-spacing: 0.3px;
  flex-shrink: 0;
}
.table-row {
  min-height: var(--row-min-h);
  padding: 4px var(--row-pad-x);
  align-items: center;
  border-radius: 7px;
  transition: background 0.2s;
}
.table-row:nth-child(odd) {
  background: rgba(18, 39, 69, 0.28);
}
.table-row:hover {
  background: rgba(22, 217, 255, 0.07);
}
.table-row > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 时间与标签 */
.time {
  color: #8299b2;
  font-family: monospace;
  font-size: var(--fs-time);
}
.tiring {
  display: inline-block;
  margin-left: 3px;
  padding: 1px 4px;
  border-radius: 3px;
  color: #ff5a7a;
  background: rgba(255, 90, 122, 0.14);
  font-size: var(--fs-tiring);
  font-style: normal;
  vertical-align: 1px;
}
.status {
  display: inline-block;
  padding: 2px 6px;
  color: #9ab2cd;
  border: 1px solid currentColor;
  border-radius: 10px;
  font-size: var(--fs-tag);
  font-style: normal;
  white-space: nowrap;
}
.status.blue {
  color: #3d8dff;
  background: rgba(61, 141, 255, 0.1);
}
.status.orange {
  color: #ffae00;
  background: rgba(255, 174, 0, 0.1);
}
.status.cyan {
  color: #00cbdd;
  background: rgba(0, 203, 221, 0.1);
}
.status.green {
  color: #00d59a;
  background: rgba(0, 213, 154, 0.1);
}

/* 滚动容器 */
.scroll-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.scroll-inner {
  will-change: transform;
  padding-bottom: clamp(6px, 0.8vw, 10px);
}
.empty {
  padding: 24px 0;
  text-align: center;
  color: #5e7c99;
  font-size: var(--fs-body);
}

/* ================== 响应式断点兜底 ================== */
/* 解决平板尺寸下，vw 计算可能偏大的问题 */
@media (max-width: 1366px) {
  .panel {
    --fs-title: 14px;
    --fs-body: 11.5px;
    --fs-time: 10px;
    --fs-tag: 10px;
    --fs-tiring: 9px;
    --row-gap: 8px;
  }
}

@media (max-width: 1024px) {
  .panel {
    --fs-title: 13.5px;
    --fs-body: 11px;
    --fs-time: 9.5px;
    --fs-tag: 9.5px;
    --row-gap: 6px;
    --row-min-h: 30px;
  }
  /* 平板下调整列宽比例，给名称留出最大空间 */
  .table-head,
  .table-row {
    grid-template-columns: 1.7fr 1.1fr 0.9fr 0.9fr;
  }
}

@media (max-width: 768px) {
  /* 极窄屏或特别小的平板竖屏，直接隐藏“发生时间”列，避免挤压 */
  .table-head,
  .table-row {
    grid-template-columns: 2fr 1.2fr 0.8fr;
  }
  .table-head span:last-child,
  .table-row span:last-child {
    display: none;
  }
}
</style>
