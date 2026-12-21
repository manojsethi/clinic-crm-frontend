import React, { useState, useEffect, useCallback } from "react";
import { Table, Button, Popconfirm, Tooltip, message } from "antd";
import type { TablePaginationConfig } from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  TabletOutlined,
  QrcodeOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import useApp from "antd/es/app/useApp";
import { adminService } from "../services/api";
import { Device } from "../types";
import AddDeviceModal from "../components/devices/AddDevice.modal";
import UpdateDeviceModal from "../components/devices/UpdateDevice.modal";
import { PageHeader, EmptyState } from "../components/ui";

const Devices: React.FC = () => {
  const navigate = useNavigate();
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddDevice, setIsAddDevice] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const { notification } = useApp();

  const fetchDevices = useCallback(
    async (p = page, size = pageSize) => {
      try {
        setLoading(true);
        const data = await adminService.getDevices({ page: p, limit: size });
        setDevices(data?.devices || []);
        setTotal(data?.pagination?.total ?? data?.devices?.length ?? 0);
      } catch {
        message.error("Failed to fetch devices");
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize]
  );

  useEffect(() => {
    fetchDevices(1, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteDevice = async (id: string) => {
    try {
      await adminService.deleteDevice(id);
      notification.success({ message: "Device removed" });
      fetchDevices();
    } catch {
      notification.error({ message: "Failed to delete device" });
    }
  };

  const columns = [
    {
      title: "Device",
      key: "device",
      render: (_: any, d: Device) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-lg text-slate-600">
            <TabletOutlined />
          </div>
          <div>
            <div className="font-semibold text-slate-900">{d.deviceName}</div>
            <div className="font-mono text-xs text-slate-500">{d.deviceId}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Added",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 160,
      render: (date?: string) => (
        <span className="text-slate-600">{date ? dayjs(date).format("D MMM YYYY") : "—"}</span>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      align: "right" as const,
      render: (_: any, record: Device) => (
        <div className="flex justify-end gap-1">
          <Tooltip title="Edit">
            <Button type="text" icon={<EditOutlined />} onClick={() => setEditingDevice(record)} />
          </Tooltip>
          <Popconfirm
            placement="left"
            title="Remove this device?"
            description="It will no longer be available for intake sessions."
            onConfirm={() => handleDeleteDevice(record._id)}
            okText="Remove"
            okButtonProps={{ danger: true }}
            cancelText="Cancel"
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
        title="Devices"
        subtitle="Tablets and kiosks that display the registration QR code to patients."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => fetchDevices()} loading={loading}>
              Refresh
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAddDevice(true)}>
              Register device
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="surface overflow-hidden xl:col-span-2">
          <Table
            columns={columns}
            dataSource={devices}
            rowKey="_id"
            loading={loading}
            scroll={{ x: 480 }}
            onChange={(p: TablePaginationConfig) => {
              const np = p.current ?? 1;
              const ns = p.pageSize ?? pageSize;
              setPage(np);
              setPageSize(ns);
              fetchDevices(np, ns);
            }}
            locale={{
              emptyText: (
                <EmptyState
                  icon={<TabletOutlined />}
                  title="No devices registered"
                  description="Register the tablet at your reception so you can start intake sessions on it."
                  action={
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAddDevice(true)}>
                      Register device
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

        <div className="surface h-fit p-6">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-xl text-teal-700 ring-1 ring-teal-100">
            <QrcodeOutlined />
          </div>
          <h3 className="m-0 text-[16px] font-semibold text-slate-900">Using a device</h3>
          <ol className="m-0 mt-3 space-y-2 pl-5 text-[13.5px] leading-relaxed text-slate-600">
            <li>Register the device here with a unique ID.</li>
            <li>
              Open <b>Start intake session</b> on that device and pick the doctor on duty.
            </li>
            <li>The device shows a QR code; each patient scans it to register.</li>
            <li>After every submission a fresh QR code appears automatically.</li>
          </ol>
          <Button block className="!mt-5" icon={<QrcodeOutlined />} onClick={() => navigate("/scan")}>
            Start intake session
          </Button>
        </div>
      </div>

      {isAddDevice && (
        <AddDeviceModal
          isModalVisible={isAddDevice}
          handleOnCloseModal={() => setIsAddDevice(false)}
          refetch={() => fetchDevices()}
        />
      )}
      {editingDevice && (
        <UpdateDeviceModal
          initialValues={editingDevice}
          isModalVisible={!!editingDevice}
          handleOnCloseModal={() => setEditingDevice(null)}
          refetch={() => fetchDevices()}
        />
      )}
    </div>
  );
};

export default Devices;
