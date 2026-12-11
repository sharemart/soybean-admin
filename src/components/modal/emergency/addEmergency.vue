<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMessage } from 'naive-ui';
import { MapPin, Siren, User, Users, X } from 'lucide-vue-next';
import { getMaintainGroupDetail } from '@/service/api/company/company';
import { fetchUserList } from '@/service/api/person/personApi';
import { createUrgentRepair } from '@/service/api/repair/repairApi';
import type { CreateUrgentRepairParams } from '@/service/api/repair/repair';
import { useElevatorSelector } from '@/hooks/selectOption/useElevatoroption';
import CustomSelect from '@/components/selectOption/Select.vue';

interface AddEmergencyTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  elevatorInfo?: { id: string; name: string };
}

const props = withDefaults(defineProps<AddEmergencyTaskModalProps>(), {
  elevatorInfo: () => ({ id: '', name: '' })
});

const emit = defineEmits(['close', 'confirm', 'success']);
const message = useMessage();

const form = ref({
  elevatorId: props.elevatorInfo?.id || '',
  elevatorName: props.elevatorInfo?.name || '',
  priority: 'CRITICAL',
  trappedCount: 0,
  description: '',
  userId: '' as string | number
});

interface MaintainerOption {
  label: string;
  value: number;
  inGroup?: boolean;
  level?: number;
}

const maintainerOptions = ref<MaintainerOption[]>([]);
const maintainerKeyword = ref('');
const maintainerLoading = ref(false);
const submitting = ref(false);
let maintainerSerial = 0;

const visibleMaintainerOptions = computed(() => {
  const keyword = maintainerKeyword.value.trim().toLowerCase();
  if (!keyword) return maintainerOptions.value;
  return maintainerOptions.value.filter(item => {
    if (item.value === 0 || item.value === Number(form.value.userId)) return true;
    return item.label.toLowerCase().includes(keyword);
  });
});

const maintainerPageSize = computed(() => Math.max(visibleMaintainerOptions.value.length, 20));

const { elevatorOptions, loading, fetchElevatorListData, hasMore, handleSearch } = useElevatorSelector();

// 加载更多电梯数据
const handleLoadMore = (page: number) => {
  fetchElevatorListData({
    limit: 20,
    page
  });
};

const resetForm = () => {
  form.value = {
    elevatorId: props.elevatorInfo?.id || '',
    elevatorName: props.elevatorInfo?.name || '',
    priority: 'CRITICAL',
    trappedCount: 0,
    description: '',
    userId: ''
  };
  maintainerOptions.value = [];
  maintainerKeyword.value = '';
};

const maintainerLabel = (name: string, phone: string | undefined, inGroup: boolean, level?: number) => {
  const tags: string[] = [];
  if (inGroup) tags.push(level === 2 ? '本梯维保小组·小组长' : '本梯维保小组');
  if (phone) tags.push(phone);
  return tags.length ? `${name}（${tags.join(' · ')}）` : name;
};

const loadGroupMembers = async (groupId: number) => {
  const res = await getMaintainGroupDetail({ group_id: groupId });
  if (res?.data?.code !== 2000) return [] as Array<{ user_id: number; realname: string; level: number }>;
  return (res.data.data?.users || [])
    .map(user => ({
      user_id: Number(user.user_id),
      realname: user.realname,
      level: Number(user.level)
    }))
    .filter(user => user.user_id > 0);
};

const loadCompanyMaintainers = async (companyId: number) => {
  const limit = 100;
  const all: Array<Record<string, any>> = [];
  let page = 1;
  let total = 0;

  do {
    const res = await fetchUserList({
      company_id: companyId,
      jobs: 1,
      is_use: 1,
      page,
      limit
    });
    if (res?.data?.code !== 2000) break;

    const data = res.data.data as { list?: Array<Record<string, any>>; total?: number } | Array<Record<string, any>>;
    const list = Array.isArray(data) ? data : data?.list || [];
    total = Array.isArray(data) ? list.length : Number(data?.total || 0);
    all.push(...list);
    if (!list.length || list.length < limit) break;
    page += 1;
  } while (page <= 20 && (total <= 0 || all.length < total));

  return all;
};

const loadMaintainers = async (groupId?: number, companyId?: number) => {
  const serial = ++maintainerSerial;
  maintainerOptions.value = [];
  maintainerKeyword.value = '';
  if (!groupId && !companyId) return;

  maintainerLoading.value = true;
  try {
    const [groupMembers, companyUsers] = await Promise.all([
      groupId ? loadGroupMembers(groupId) : Promise.resolve([]),
      companyId ? loadCompanyMaintainers(companyId) : Promise.resolve([])
    ]);
    if (serial !== maintainerSerial) return;

    const groupMap = new Map(groupMembers.map(user => [user.user_id, user]));
    const options: MaintainerOption[] = [];
    const seen = new Set<number>();

    companyUsers.forEach(item => {
      const userId = Number(item.user_id);
      const jobs = item.jobs === undefined || item.jobs === null || item.jobs === '' ? 1 : Number(item.jobs);
      const inService =
        item.is_use === undefined || item.is_use === null || item.is_use === '' ? 1 : Number(item.is_use);
      const itemCompanyId = Number(item.company_id);
      const sameCompany = !itemCompanyId || !companyId || itemCompanyId === companyId;
      if (userId <= 0 || jobs !== 1 || inService !== 1 || !sameCompany || seen.has(userId)) return;

      const groupUser = groupMap.get(userId);
      const name = item.realname || item.user_name || groupUser?.realname || `用户${userId}`;
      seen.add(userId);
      options.push({
        label: maintainerLabel(name, item.phone, Boolean(groupUser), groupUser?.level),
        value: userId,
        inGroup: Boolean(groupUser),
        level: groupUser?.level
      });
    });

    groupMembers
      .filter(user => (user.level === 1 || user.level === 2) && !seen.has(user.user_id))
      .forEach(user => {
        seen.add(user.user_id);
        options.push({
          label: maintainerLabel(user.realname || `用户${user.user_id}`, undefined, true, user.level),
          value: user.user_id,
          inGroup: true,
          level: user.level
        });
      });

    options.sort((left, right) => {
      if (left.inGroup !== right.inGroup) return left.inGroup ? -1 : 1;
      if (left.inGroup && left.level !== right.level) return (left.level || 99) - (right.level || 99);
      return left.label.localeCompare(right.label, 'zh');
    });

    maintainerOptions.value = [{ label: '不指定（通知维保小组成员）', value: 0 }, ...options];
  } catch (error) {
    console.error(error);
    if (serial === maintainerSerial) maintainerOptions.value = [];
  } finally {
    if (serial === maintainerSerial) maintainerLoading.value = false;
  }
};

watch(
  () => props.isOpen,
  val => {
    if (val) {
      resetForm();
      fetchElevatorListData({
        limit: 20,
        page: 1
      });
    }
  },
  { immediate: true }
);

watch(
  () => props.elevatorInfo,
  val => {
    if (val) {
      form.value.elevatorId = val.id || '';
      form.value.elevatorName = val.name || '';
    }
  },
  { immediate: true }
);

const handleElevatorChange = (val: string | number) => {
  const target = elevatorOptions.value.find(item => item.value === val);
  form.value.elevatorName = target?.label || '';
  form.value.userId = '';
  loadMaintainers(Number(target?.group_id) || undefined, Number(target?.company_id3) || undefined);
};

watch(
  () => form.value.trappedCount,
  val => {
    const text = `被困人数是${val}人`;
    const desc = form.value.description || '';
    const regex = /被困人数是\d+人/;
    if (regex.test(desc)) {
      form.value.description = desc.replace(regex, text);
    } else {
      form.value.description = desc ? `${desc}\n${text}` : text;
    }
  }
);

const doConfirm = async () => {
  if (submitting.value) return;
  if (!form.value.elevatorId) {
    message.warning('请选择故障电梯！');
    return;
  }
  if (!form.value.description.trim()) {
    message.warning('请填写故障描述！');
    return;
  }

  const params: CreateUrgentRepairParams = {
    elevator_id: Number(form.value.elevatorId),
    syn: form.value.description.trim(),
    is_tiring: form.value.priority === 'CRITICAL' ? 1 : 0
  };
  const userId = Number(form.value.userId);
  if (userId > 0) params.user_id = userId;

  submitting.value = true;
  try {
    const res = await createUrgentRepair(params);
    if (res.data?.code === 2000) {
      message.success('急修单创建成功！');
      emit('confirm');
      emit('success');
      emit('close');
    } else {
      message.error(res.data?.message || '创建失败');
    }
  } catch (err) {
    console.error(err);
    message.error('提交失败，请重试');
  } finally {
    submitting.value = false;
  }
};

const doClose = () => {
  emit('close');
};
</script>

<template>
  <div v-if="isOpen" class="fixed inset-0 z-[2000] flex items-center justify-center p-4">
    <div class="absolute inset-0 bg-slate-950/80 backdrop-blur-md" @click="doClose"></div>

    <div
      class="relative max-w-2xl w-full flex flex-col overflow-hidden border border-rose-500/20 rounded-[2.5rem] bg-white shadow-2xl dark:bg-slate-900"
    >
      <div class="flex items-center justify-between border-b border-slate-100 bg-rose-500/5 p-8 dark:border-slate-800">
        <div class="flex items-center gap-4">
          <div class="rounded-2xl bg-rose-500 p-3 text-white">
            <Siren :size="28" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-xl text-rose-600 font-black uppercase dark:text-rose-500">急修调度指令</h3>
            </div>
          </div>
        </div>
        <button class="rounded-full p-2 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800" @click="doClose">
          <X :size="24" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-8">
        <div class="space-y-6">
          <div class="space-y-2">
            <label class="pl-1 text-[10px] text-slate-400 font-black uppercase">故障电梯标识 *</label>
            <CustomSelect
              v-model="form.elevatorId"
              :options="elevatorOptions"
              :loading="loading"
              :page-size="20"
              :has-more="hasMore"
              placeholder="请选择故障电梯"
              :icon="MapPin"
              @load-more="handleLoadMore"
              @change="handleElevatorChange"
              @search="handleSearch"
            />
          </div>

          <div class="space-y-2">
            <label class="pl-1 text-[10px] text-slate-400 font-black uppercase">故障等级判定 *</label>
            <div class="flex gap-2">
              <button
                class="flex-1 border rounded-2xl py-3.5 text-[10px] font-black uppercase"
                :class="[
                  form.priority === 'CRITICAL'
                    ? 'bg-rose-500 text-white border-rose-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 text-slate-400'
                ]"
                @click="form.priority = 'CRITICAL'"
              >
                特级 (困人)
              </button>
              <button
                class="flex-1 border rounded-2xl py-3.5 text-[10px] font-black uppercase"
                :class="[
                  form.priority === 'MAJOR'
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 text-slate-400'
                ]"
                @click="form.priority = 'MAJOR'"
              >
                重大 (停梯)
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <label class="pl-1 text-[10px] text-slate-400 font-black uppercase">被困人数预估</label>
            <div
              class="flex items-center gap-4 border border-slate-200 rounded-2xl bg-slate-50 p-2 px-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <Users :size="18" class="text-slate-400" />
              <input v-model.number="form.trappedCount" type="range" min="0" max="100" class="flex-1 accent-rose-500" />
              <span class="w-8 text-center text-lg font-black">{{ form.trappedCount }}</span>
            </div>
          </div>

          <div class="space-y-2">
            <label class="pl-1 text-[10px] text-slate-400 font-black uppercase">指定维保人员</label>
            <CustomSelect
              v-model="form.userId"
              :options="visibleMaintainerOptions"
              :loading="maintainerLoading"
              :disabled="!form.elevatorId || maintainerLoading"
              :has-more="false"
              :page-size="maintainerPageSize"
              placeholder="不选则按电梯维保小组通知"
              :icon="User"
              @search="maintainerKeyword = $event"
            />
            <p class="pl-1 text-[10px] text-slate-400 font-medium">
              可选当前维保公司全部维保人员，标有「本梯维保小组」的是这台电梯的小组成员。选定后只通知该人员；不选则通知整个维保小组
            </p>
          </div>

          <div class="space-y-2">
            <label class="pl-1 text-[10px] text-slate-400 font-black uppercase">现场详细描述 *</label>
            <textarea
              v-model="form.description"
              class="min-h-[100px] w-full border border-slate-200 rounded-[1.5rem] bg-slate-50 p-5 text-sm outline-none dark:border-slate-800 dark:bg-slate-950"
              placeholder="请输入现场反馈或警情摘要..."
            ></textarea>
          </div>
        </div>
      </div>

      <div
        class="flex items-center justify-end gap-4 border-t border-slate-100 bg-slate-50/30 p-8 dark:border-slate-800 dark:bg-slate-950/20"
      >
        <button
          class="rounded-2xl bg-slate-100 px-8 py-3 text-[10px] text-slate-500 font-black uppercase"
          @click="doClose"
        >
          取消调度
        </button>
        <button
          class="rounded-2xl bg-rose-500 px-10 py-3 text-[10px] text-white font-black uppercase disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="submitting"
          @click="doConfirm"
        >
          {{ submitting ? '提交中' : '提交' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar {
  scrollbar-width: thin;
}
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  @apply bg-slate-300 dark:bg-slate-700 rounded-full;
}
</style>
