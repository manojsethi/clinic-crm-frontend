import React, { useState, useEffect, useRef, useCallback } from "react";
import { Table, Tag, Button, DatePicker, Input, Tooltip, message } from "antd";
import type { TablePaginationConfig } from "antd";
import {
  SearchOutlined,
  ReloadOutlined,
  ArrowRightOutlined,
  InboxOutlined,
  PhoneOutlined,
  LockOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { registrationService } from "../services/api";
import { Registration } from "../types";
import { useAuth } from "../context/AuthContext";
import { PageHeader, PersonAvatar, EmptyState } from "../components/ui";
import { ageInDays, formatAge } from "../utils/format";

const { RangePicker } = DatePicker;
type Range = [dayjs.Dayjs, dayjs.Dayjs] | null;

const sexTone: Record<string, string> = { Male: "blue", Female: "magenta", Other: "purple" };

export const RegistrationManagement: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isDoctor = user?.role === "doctor";
  const canOpenDetail = user?.role === "admin" || isDoctor;

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [dateRange, setDateRange] = useState<Range>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchRegistrations = useCallback(
    async (search: string, dates: Range, p: number, size: number) => {
      if (!user) return;
      try {
        setLoading(true);
        const params = {
          page: p,
          limit: size,
          search: search || undefined,
          ...(dates && {
            startDate: dates[0].startOf("day").toISOString(),
            endDate: dates[1].startOf("day").toISOString(),
          }),
        };
        const response = isDoctor
          ? await registrationService.getRegistrationsByDoctor(user.id, params)
          : await registrationService.getRegistrations(params);
        setRegistrations(response.registrations);
        setTotal(response.pagination?.total ?? response.registrations.length);
      } catch {
        message.error("Failed to fetch registrations");
      } finally {
        setLoading(false);
      }
    },
    [user, isDoctor]
  );

  useEffect(() => {
    fetchRegistrations("", null, 1, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRegistrations]);

  const handleSearch = (value: string) => {
    setSearchText(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      fetchRegistrations(value, dateRange, 1, pageSize);
    }, 400);
  };

  const handleDateChange = (dates: any) => {
    const r = (dates as Range) ?? null;
    setDateRange(r);
    setPage(1);
    fetchRegistrations(searchText, r, 1, pageSize);
  };

  const handleTableChange = (p: TablePaginationConfig) => {
    const nextPage = p.current ?? 1;
    const nextSize = p.pageSize ?? pageSize;
    setPage(nextPage);
    setPageSize(nextSize);
    fetchRegistrations(searchText, dateRange, nextPage, nextSize);
  };

  const clearFilters = () => {
    setSearchText("");
    setDateRange(null);
    setPage(1);
    fetchRegistrations("", null, 1, pageSize);
  };

  const hasFilters = !!searchText || !!dateRange;

  const columns = [
    {
      title: "Patient",
      key: "name",
      render: (_: any, r: Registration) => (
        <div className="flex items-center gap-3">
          <PersonAvatar name={r.name} size={38} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-slate-900">{r.name}</div>
            <div className="truncate text-xs text-slate-500">
              {r.contactNumber ? (
                <>
                  <PhoneOutlined /> +{r.contactNumber.replace(/^\+/, "")}
                </>
              ) : (
                r.email || "No contact info"
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Age / Sex",
      key: "age",
      width: 140,
      render: (_: any, r: Registration) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-700">{formatAge(ageInDays(r))}</span>
          <Tag color={sexTone[r.sex] ?? "default"} className="!m-0 !rounded-full">
            {r.sex}
          </Tag>
        </div>
      ),
    },
    ...(!isDoctor
      ? [
          {
            title: "Doctor",
            dataIndex: "doctorId",
            key: "doctorId",
            render: (doctor: any) =>
              doctor?.username ? (
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-teal-500" />
                  <span className="text-slate-700">Dr. {doctor.username}</span>
                </div>
              ) : (
                <Tag>Unassigned</Tag>
              ),
          },
        ]
      : []),
    {
      title: "Symptoms / concern",
      dataIndex: "symptoms",
      key: "symptoms",
      ellipsis: { showTitle: false },
      render: (symptoms: string) => (
        <Tooltip title={symptoms} placement="topLeft">
          <span className="text-slate-600">{symptoms || "—"}</span>
        </Tooltip>
      ),
    },
    {
      title: "Registered",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 150,
      render: (date: string) => (
        <div className="leading-tight">
          <div className="text-slate-800">{dayjs(date).format("D MMM YYYY")}</div>
          <div className="text-xs text-slate-500">{dayjs(date).format("h:mm A")}</div>
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      align: "right" as const,
      render: (_: any, r: Registration) =>
        canOpenDetail ? (
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/registration-detail/${r._id}`);
            }}
          >
            Open <ArrowRightOutlined />
          </Button>
        ) : (
          <Tooltip title="Only admins and doctors can open full medical records">
            <LockOutlined className="text-slate-300" />
          </Tooltip>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Patients"
        title={isDoctor ? "My patients" : "Patient registrations"}
        subtitle={
          isDoctor
            ? "Patients who registered for a session with you."
            : "Everyone who has checked in through an intake session."
        }
        actions={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => fetchRegistrations(searchText, dateRange, page, pageSize)}
            loading={loading}
          >
            Refresh
          </Button>
        }
      />

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center">
          <Input
            allowClear
            size="large"
            placeholder="Search by patient name or symptoms…"
            prefix={<SearchOutlined className="!text-slate-400" />}
            value={searchText}
            onChange={(e) => handleSearch(e.target.value)}
            className="md:max-w-md"
          />
          <RangePicker
            size="large"
            value={dateRange as any}
            onChange={handleDateChange}
            presets={[
              { label: "Today", value: [dayjs(), dayjs()] },
              { label: "Last 7 days", value: [dayjs().subtract(6, "day"), dayjs()] },
              { label: "Last 30 days", value: [dayjs().subtract(29, "day"), dayjs()] },
              { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
            ]}
            disabledDate={(d) => d.isAfter(dayjs(), "day")}
          />
          <div className="flex items-center gap-3 md:ml-auto">
            {hasFilters && (
              <Button type="link" onClick={clearFilters} className="!px-0">
                Clear filters
              </Button>
            )}
            <span className="whitespace-nowrap text-[13px] text-slate-500">
              <span className="font-semibold text-slate-800">{total}</span>{" "}
              {total === 1 ? "patient" : "patients"}
            </span>
          </div>
        </div>

        <Table
          columns={columns}
          dataSource={registrations}
          rowKey="_id"
          loading={loading}
          scroll={{ x: 860 }}
          onChange={handleTableChange}
          rowClassName={() => (canOpenDetail ? "clickable-row" : "")}
          onRow={(r) => ({
            onClick: () => canOpenDetail && navigate(`/registration-detail/${r._id}`),
          })}
          locale={{
            emptyText: (
              <EmptyState
                icon={<InboxOutlined />}
                title={hasFilters ? "No patients match your filters" : "No registrations yet"}
                description={
                  hasFilters
                    ? "Try a different name or widen the date range."
                    : "Patients appear here once they scan the QR code and submit the form."
                }
                action={hasFilters && <Button onClick={clearFilters}>Clear filters</Button>}
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (t, range) => `${range[0]}–${range[1]} of ${t}`,
            className: "!px-4",
          }}
        />
      </div>
    </div>
  );
};
