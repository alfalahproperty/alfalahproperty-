import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { usePmsData } from '../../context/PmsDataContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { formatDateTime } from '../../utils/format';

const PAGE_SIZE = 15;

export function ActivityLogsPage() {
  const { activityLogs } = usePmsData();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [page, setPage] = useState(1);

  const modules = useMemo(() => {
    const set = new Set(activityLogs.map((l) => l.module).filter(Boolean));
    return Array.from(set).sort();
  }, [activityLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityLogs.filter((l) => {
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        (l.details ?? '').toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q)
      );
    });
  }, [activityLogs, search, moduleFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#10264A]">System Activity Logs</h2>
        <p className="text-sm text-[#718096] mt-0.5">
          Immutable audit trail of system writes, role updates, agreements, and payments.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, actor name, or details..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={History}
              title="No activity logs recorded"
              description="System actions across properties, agreements, payments, and user management will appear here."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Module</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {paginated.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F5F7FB]/60">
                      <td className="py-2.5 px-4 text-xs text-[#718096] whitespace-nowrap tabular-nums">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-[#10264A]">
                          {log.actorName}
                        </span>
                        <span className="text-xs text-[#718096] capitalize ml-1.5">
                          ({log.actorRole})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-[#173B69]">
                        {log.module}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#182235]">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#718096]">
                        {log.details || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={page}
              totalItems={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
