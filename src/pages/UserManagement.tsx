import React, { useState, useEffect, useCallback } from "react";
import { Table, Tag, Button, Popconfirm, Tooltip, Segmented, message } from "antd";
import type { TablePaginationConfig } from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import useApp from "antd/es/app/useApp";
import { adminService } from "../services/api";
import AddUserModal from "../components/userManagement/AddUser.modal";
import UpdateUserModal from "../components/userManagement/UpdateUser.modal";
import { User } from "../types";
import { PageHeader, PersonAvatar, EmptyState } from "../components/ui";
import { roleMeta } from "../utils/format";

type RoleFilter = "all" | "admin" | "doctor" | "staff";

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<(User & { createdAt?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddUser, setIsAddUser] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const { notification } = useApp();

  const fetchUsers = useCallback(
    async (p = page, size = pageSize, role = roleFilter) => {
      try {
        setLoading(true);
        const data: any = await adminService.getUsers({
          page: p,
          limit: size,
          role: role === "all" ? undefined : role,
        });
        setUsers(data.users);
        setTotal(data.pagination?.total ?? data.users.length);
      } catch {
        message.error("Failed to fetch users");
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, roleFilter]
  );

  useEffect(() => {
    fetchUsers(1, pageSize, "all");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteUser = async (id: string, userRole?: string) => {
    try {
      const response = await adminService.deleteUser(id);
      notification.success({
        message:
          response.msg ||
          (userRole === "doctor"
            ? "Doctor and all related data deleted"
            : "User deleted"),
      });
      fetchUsers();
    } catch (error: any) {
      notification.error({ message: error.response?.data?.msg || "Failed to delete user" });
    }
  };

  const columns = [
    {
      title: "Member",
      dataIndex: "username",
      key: "username",
      render: (text: string, record: User) => (
        <div className="flex items-center gap-3">
          <PersonAvatar name={text} size={38} />
          <div>
            <div className="font-semibold text-slate-900">
              {record.role === "doctor" ? "Dr. " : ""}
              {text}
            </div>
            <div className="text-xs text-slate-500">@{text}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      key: "role",
      width: 280,
      render: (role: string) => (
        <div>
          <Tag color={roleMeta[role]?.color} className="!rounded-full !px-3">
            {roleMeta[role]?.label ?? role}
          </Tag>
          <div className="mt-1 hidden text-xs text-slate-500 xl:block">
            {roleMeta[role]?.description}
          </div>
        </div>
      ),
    },
    {
      title: "Added",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 140,
      render: (date: string) => (
        <span className="text-slate-600">{date ? dayjs(date).format("D MMM YYYY") : "—"}</span>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      align: "right" as const,
      render: (_: any, record: User) => (
        <div className="flex justify-end gap-1">
          <Tooltip title="Edit">
            <Button type="text" icon={<EditOutlined />} onClick={() => setEditingUser(record)} />
          </Tooltip>
          <Popconfirm
            placement="left"
            title={record.role === "doctor" ? "Delete doctor and all related data?" : "Delete this user?"}
            description={
              record.role === "doctor"
                ? "Their patient registrations and device sessions will be removed permanently."
                : "This action cannot be undone."
            }
            onConfirm={() => handleDeleteUser(record._id, record.role)}
            okText="Delete"
            cancelText="Cancel"
            okButtonProps={{ danger: true }}
          >
            <Button type="text" danger icon={<DeleteOutlined />} aria-label="Delete" />
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Staff & doctors"
        subtitle="Create accounts and control what each person can access."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => fetchUsers()} loading={loading}>
              Refresh
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAddUser(true)}>
              Add member
            </Button>
          </>
        }
      />

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Segmented<RoleFilter>
            value={roleFilter}
            onChange={(v) => {
              setRoleFilter(v);
              setPage(1);
              fetchUsers(1, pageSize, v);
            }}
            options={[
              { label: "All", value: "all" },
              { label: "Doctors", value: "doctor" },
              { label: "Staff", value: "staff" },
              { label: "Admins", value: "admin" },
            ]}
          />
          <span className="text-[13px] text-slate-500">
            <span className="font-semibold text-slate-800">{total}</span> members
          </span>
        </div>
        <Table
          columns={columns}
          dataSource={users}
          rowKey="_id"
          loading={loading}
          scroll={{ x: 640 }}
          onChange={(p: TablePaginationConfig) => {
            const np = p.current ?? 1;
            const ns = p.pageSize ?? pageSize;
            setPage(np);
            setPageSize(ns);
            fetchUsers(np, ns);
          }}
          locale={{
            emptyText: (
              <EmptyState
                icon={<TeamOutlined />}
                title="No members here yet"
                description="Add doctors and front-desk staff so they can sign in."
                action={
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAddUser(true)}>
                    Add member
                  </Button>
                }
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t, range) => `${range[0]}–${range[1]} of ${t}`,
            className: "!px-4",
          }}
        />
      </div>

      {isAddUser && (
        <AddUserModal
          isModalVisible={isAddUser}
          handleOnCloseModal={() => setIsAddUser(false)}
          refetch={() => fetchUsers()}
        />
      )}
      {editingUser && (
        <UpdateUserModal
          initialValues={editingUser}
          isModalVisible={!!editingUser}
          handleOnCloseModal={() => setEditingUser(null)}
          refetch={() => fetchUsers()}
        />
      )}
    </div>
  );
};
