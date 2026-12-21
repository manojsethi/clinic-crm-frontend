import React, { useState, useEffect } from "react";
import {
  Button,
  Upload,
  Input,
  Form,
  Table,
  Tag,
  Modal,
  message,
  Tabs,
  Tooltip,
  Popconfirm,
  Steps,
  Segmented,
} from "antd";
import type { UploadProps } from "antd";
import {
  UploadOutlined,
  LinkOutlined,
  FileTextOutlined,
  PictureOutlined,
  QrcodeOutlined,
  DeleteOutlined,
  DownloadOutlined,
  PlusOutlined,
  SearchOutlined,
  InboxOutlined,
  CheckCircleFilled,
  ExportOutlined,
  CopyOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  FolderOpenOutlined,
} from "@ant-design/icons";
import { QRCodeSVG } from "qrcode.react";
import QRCode from "qrcode";
import dayjs from "dayjs";
import type { FileItem } from "../types";
import { fileManagerService } from "../services/api";
import useApp from "antd/es/app/useApp";
import { useAuth } from "../context/AuthContext";
import { PageHeader, EmptyState } from "../components/ui";
import { formatBytes } from "../utils/format";

const { TextArea } = Input;

type UploadType = "file" | "image" | "url";

const typeMeta: Record<UploadType, { icon: React.ReactNode; label: string; hint: string; color: string; tone: string }> = {
  file: {
    icon: <FileTextOutlined />,
    label: "Document",
    hint: "PDFs, reports, prescriptions",
    color: "orange",
    tone: "bg-amber-50 text-amber-700 ring-amber-100",
  },
  image: {
    icon: <PictureOutlined />,
    label: "Image",
    hint: "Photos, scans, X-rays",
    color: "blue",
    tone: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  url: {
    icon: <LinkOutlined />,
    label: "Web link",
    hint: "Videos, articles, forms",
    color: "cyan",
    tone: "bg-teal-50 text-teal-700 ring-teal-100",
  },
};

const creatorOf = (f: FileItem) =>
  typeof f.createdBy === "object" && f.createdBy ? f.createdBy : { _id: String(f.createdBy ?? ""), username: "", role: undefined };

const qrUrlFor = (file: FileItem) => `${window.location.origin}/qr/${file._id}`;

/** Renders a printable PNG card (title + QR) and downloads it. */
const downloadQrCard = async (file: FileItem) => {
  const W = 800;
  const H = 980;
  const dataUrl = await QRCode.toDataURL(qrUrlFor(file), {
    width: 640,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  const img = new Image();
  img.src = dataUrl;
  await img.decode();

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0d9488";
  ctx.fillRect(0, 0, W, 12);

  const name = file.name.length > 38 ? file.name.slice(0, 36) + "…" : file.name;
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 36px Inter, Arial, sans-serif";
  ctx.fillText(name, W / 2, 92);
  ctx.fillStyle = "#64748b";
  ctx.font = "24px Inter, Arial, sans-serif";
  ctx.fillText("Scan with your phone camera to open", W / 2, 136);
  ctx.drawImage(img, (W - 640) / 2, 180, 640, 640);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "20px Inter, Arial, sans-serif";
  ctx.fillText("Clinic CRM", W / 2, 900);

  const link = document.createElement("a");
  link.download = `QR_${file.name.replace(/[^a-z0-9]/gi, "_")}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
};

const FileManager: React.FC = () => {
  const [activeTab, setActiveTab] = useState("manage");
  const [uploadForm] = Form.useForm();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [selectedFileForQR, setSelectedFileForQR] = useState<FileItem | null>(null);
  const [searchText, setSearchText] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [uploadType, setUploadType] = useState<UploadType>("file");
  const [currentStep, setCurrentStep] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<FileItem | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const { notification } = useApp();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [scope, setScope] = useState<"all" | "mine" | "clinic">("all");
  const isMine = (f: FileItem) => creatorOf(f)._id === user?.id;
  const isClinic = (f: FileItem) => creatorOf(f).role === "admin";
  const canDelete = (f: FileItem) => isAdmin || isMine(f);
  const visibleFiles = files.filter((f) =>
    scope === "all" ? true : scope === "mine" ? isMine(f) : isClinic(f)
  );

  const loadFiles = async () => {
    try {
      setLoading(true);
      const response = await fileManagerService.getFiles({
        type: filterType === "all" ? undefined : filterType,
        search: searchText || undefined,
        limit: 500,
      });
      setFiles(response.files);
    } catch (error: any) {
      notification.error({ message: error?.response?.data?.message || "Failed to load files" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadFiles, searchText ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterType, searchText]);

  const handleUpload = async (values: any) => {
    try {
      setSubmitting(true);
      if (uploadType === "url") {
        const response = await fileManagerService.createUrlFile({
          name: values.name,
          url: values.url,
          description: values.description,
          tags: values.tags || [],
        });
        if (response.success && response.file) {
          setUploadedFile(response.file);
          setFiles((prev) => [response.file!, ...prev]);
          setCurrentStep(2);
          message.success("Link added");
        } else {
          message.error(response.message || "Failed to add URL");
        }
      }
    } catch {
      message.error(`Failed to upload ${uploadType}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadFile = async () => {
    if (!selectedFile) {
      message.error("Please select a file first");
      return;
    }
    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("name", selectedFile.name);
      formData.append("description", uploadForm.getFieldValue("description") || "");
      formData.append("tags", JSON.stringify(uploadForm.getFieldValue("tags") || []));
      const response = await fileManagerService.uploadFile(formData);
      if (response.success && response.file) {
        setUploadedFile(response.file);
        setFiles((prev) => [response.file!, ...prev]);
        setCurrentStep(2);
        setSelectedFile(null);
        message.success("File uploaded");
      } else {
        message.error(response.message || "Failed to upload file");
      }
    } catch {
      message.error("Failed to upload file");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadQR = async (file: FileItem) => {
    try {
      await downloadQrCard(file);
      message.success("QR code downloaded");
    } catch {
      message.error("Could not generate QR image");
    }
  };

  const handleDownloadFile = async (record: FileItem) => {
    try {
      const blob = await fileManagerService.downloadFile(record._id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = record.name;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Failed to download file");
    }
  };

  const handleResetUpload = () => {
    setCurrentStep(0);
    setUploadedFile(null);
    setSelectedFile(null);
    uploadForm.resetFields();
    setUploadType("file");
  };

  const handleDeleteFile = async (fileId: string) => {
    try {
      const response = await fileManagerService.deleteFile(fileId);
      if (response.success) {
        setFiles((prev) => prev.filter((f) => f._id !== fileId));
        message.success("File deleted");
      } else {
        message.error(response.message || "Failed to delete file");
      }
    } catch (error: any) {
      message.error(error?.response?.data?.message || "Failed to delete file");
    }
  };

  const copyLink = async (file: FileItem) => {
    try {
      await navigator.clipboard.writeText(qrUrlFor(file));
      message.success("Link copied");
    } catch {
      message.error("Could not copy link");
    }
  };

  const columns = [
    {
      title: "Name",
      dataIndex: "name",
      key: "name",
      render: (text: string, record: FileItem) => {
        const m = typeMeta[record.type];
        return (
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ring-1 ${m.tone}`}>
              {m.icon}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold text-slate-900">{text}</div>
              <div className="truncate text-xs text-slate-500">
                {record.description || (record.type === "url" ? record.url : "No description")}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: "Type",
      dataIndex: "type",
      key: "type",
      width: 120,
      render: (type: UploadType) => (
        <Tag color={typeMeta[type].color} className="!rounded-full">
          {typeMeta[type].label}
        </Tag>
      ),
    },
    {
      title: "Added by",
      key: "createdBy",
      width: 160,
      render: (_: any, f: FileItem) =>
        isMine(f) ? (
          <span className="font-medium text-slate-700">You</span>
        ) : isClinic(f) ? (
          <Tooltip title="Uploaded by an admin — shared with all doctors">
            <Tag color="purple" className="!rounded-full">Clinic-wide</Tag>
          </Tooltip>
        ) : (
          <span className="text-slate-600">Dr. {creatorOf(f).username || "—"}</span>
        ),
    },
    {
      title: "Size",
      dataIndex: "size",
      key: "size",
      width: 100,
      render: (size: number) => <span className="text-slate-600">{formatBytes(size)}</span>,
    },
    {
      title: "Added",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 130,
      render: (date: string) => <span className="text-slate-600">{dayjs(date).format("D MMM YYYY")}</span>,
    },
    {
      title: "",
      key: "actions",
      width: 200,
      align: "right" as const,
      render: (_: any, record: FileItem) => (
        <div className="flex justify-end gap-1">
          <Button
            size="small"
            icon={<QrcodeOutlined />}
            onClick={() => {
              setSelectedFileForQR(record);
              setQrModalVisible(true);
            }}
          >
            QR
          </Button>
          {record.type === "url" ? (
            <Tooltip title="Open link">
              <Button type="text" icon={<ExportOutlined />} onClick={() => window.open(record.url, "_blank")} />
            </Tooltip>
          ) : (
            <Tooltip title="Download file">
              <Button type="text" icon={<DownloadOutlined />} onClick={() => handleDownloadFile(record)} />
            </Tooltip>
          )}
          {canDelete(record) && (
          <Popconfirm
            placement="left"
            title="Delete this file?"
            description="Its QR code will stop working."
            onConfirm={() => handleDeleteFile(record._id)}
            okText="Delete"
            okButtonProps={{ danger: true }}
            cancelText="Cancel"
          >
            <Button type="text" danger icon={<DeleteOutlined />} aria-label="Delete" />
          </Popconfirm>
          )}
        </div>
      ),
    },
  ];

  const uploadProps: UploadProps = {
    name: "file",
    multiple: false,
    beforeUpload: (file: File) => {
      setSelectedFile(file);
      return false;
    },
    onRemove: () => setSelectedFile(null),
    showUploadList: true,
    accept: uploadType === "image" ? "image/*" : "*/*",
    fileList: selectedFile ? [{ uid: "1", name: selectedFile.name, status: "done", url: "" }] : [],
  };

  const QrPreview: React.FC<{ file: FileItem }> = ({ file }) => (
    <div className="flex flex-col items-center">
      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <QRCodeSVG value={qrUrlFor(file)} size={200} level="M" />
      </div>
      <div className="mt-4 text-center">
        <div className="text-[16px] font-semibold text-slate-900">{file.name}</div>
        {file.description && <div className="mt-0.5 text-[13px] text-slate-500">{file.description}</div>}
      </div>
      <div className="mt-4 flex w-full items-center gap-2 rounded-xl bg-slate-50 p-2 pl-3 ring-1 ring-slate-100">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-500">{qrUrlFor(file)}</span>
        <Button size="small" icon={<CopyOutlined />} onClick={() => copyLink(file)}>
          Copy
        </Button>
      </div>
    </div>
  );

  const uploadWizard = (
    <div className="surface p-6 lg:p-8">
      <Steps
        current={currentStep}
        size="small"
        className="!mb-8"
        items={[{ title: "Choose type" }, { title: "Add content" }, { title: "QR code ready" }]}
      />

      {currentStep === 0 && (
        <div className="animate-fade-up">
          <h3 className="m-0 text-[17px] font-semibold text-slate-900">What would you like to share?</h3>
          <p className="m-0 mt-1 text-[13.5px] text-slate-500">
            Patients will scan a QR code to open or download it — no login needed.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
            {(Object.keys(typeMeta) as UploadType[]).map((t) => {
              const m = typeMeta[t];
              const active = uploadType === t;
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => setUploadType(t)}
                  className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 bg-white p-4 text-left transition md:flex-col md:items-start ${
                    active ? "border-teal-500 shadow-[0_0_0_4px_rgba(13,148,136,0.1)]" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ring-1 ${m.tone}`}>
                    {m.icon}
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold text-slate-900">{m.label}</span>
                    <span className="block text-[12.5px] text-slate-500">{m.hint}</span>
                  </span>
                  {active && <CheckCircleFilled className="ml-auto text-lg text-teal-600 md:hidden" />}
                </button>
              );
            })}
          </div>
          <div className="mt-8 flex justify-end">
            <Button type="primary" size="large" onClick={() => setCurrentStep(1)}>
              Continue <ArrowRightOutlined />
            </Button>
          </div>
        </div>
      )}

      {currentStep === 1 && (
        <div className="mx-auto max-w-2xl animate-fade-up">
          <h3 className="m-0 mb-6 text-[17px] font-semibold text-slate-900">
            {uploadType === "url" ? "Add a web link" : `Upload ${uploadType === "image" ? "an image" : "a document"}`}
          </h3>

          {uploadType === "url" ? (
            <Form form={uploadForm} layout="vertical" onFinish={handleUpload} size="large" requiredMark={false}>
              <Form.Item name="name" label="Title" rules={[{ required: true, message: "Please enter a title" }]}>
                <Input placeholder="e.g. Post-surgery exercise video" />
              </Form.Item>
              <Form.Item
                name="url"
                label="URL"
                rules={[
                  { required: true, message: "Please enter a URL" },
                  { type: "url", message: "Please enter a valid URL (https://…)" },
                ]}
              >
                <Input prefix={<LinkOutlined className="!text-slate-400" />} placeholder="https://example.com" />
              </Form.Item>
              <Form.Item name="description" label="Description (optional)">
                <TextArea rows={3} placeholder="What patients will find at this link" />
              </Form.Item>
              <div className="flex justify-between">
                <Button icon={<ArrowLeftOutlined />} onClick={() => setCurrentStep(0)}>
                  Back
                </Button>
                <Button type="primary" htmlType="submit" loading={submitting} icon={<PlusOutlined />}>
                  Add link & create QR
                </Button>
              </div>
            </Form>
          ) : (
            <Form form={uploadForm} layout="vertical" size="large">
              <Form.Item>
                <Upload.Dragger {...uploadProps}>
                  <p className="ant-upload-drag-icon">
                    <InboxOutlined />
                  </p>
                  <p className="ant-upload-text">Click or drag {uploadType === "image" ? "an image" : "a file"} here</p>
                  <p className="ant-upload-hint">
                    {uploadType === "image" ? "JPG, PNG or GIF" : "Any file type — PDFs work best"}
                  </p>
                </Upload.Dragger>
              </Form.Item>
              <Form.Item name="description" label="Description (optional)">
                <TextArea rows={3} placeholder="Short note shown to patients" />
              </Form.Item>
              <div className="flex justify-between">
                <Button icon={<ArrowLeftOutlined />} onClick={() => setCurrentStep(0)}>
                  Back
                </Button>
                <Button
                  type="primary"
                  onClick={handleUploadFile}
                  loading={submitting}
                  disabled={!selectedFile}
                  icon={<UploadOutlined />}
                >
                  Upload & create QR
                </Button>
              </div>
            </Form>
          )}
        </div>
      )}

      {currentStep === 2 && uploadedFile && (
        <div className="mx-auto max-w-sm animate-fade-up text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-medium text-emerald-700 ring-1 ring-emerald-100">
            <CheckCircleFilled /> Ready to share
          </div>
          <QrPreview file={uploadedFile} />
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button block type="primary" icon={<DownloadOutlined />} onClick={() => handleDownloadQR(uploadedFile)}>
              Download QR
            </Button>
            <Button block onClick={handleResetUpload} icon={<PlusOutlined />}>
              Add another
            </Button>
          </div>
          <Button type="link" className="!mt-2" onClick={() => setActiveTab("manage")}>
            View all files
          </Button>
        </div>
      )}
    </div>
  );

  const library = (
    <div className="surface overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center">
        <Input
          allowClear
          size="large"
          placeholder="Search files…"
          prefix={<SearchOutlined className="!text-slate-400" />}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className="md:max-w-sm"
        />
        <Segmented
          value={filterType}
          onChange={(v) => setFilterType(v as string)}
          options={[
            { label: "All", value: "all" },
            { label: "Documents", value: "file" },
            { label: "Images", value: "image" },
            { label: "Links", value: "url" },
          ]}
        />
        <Segmented
          value={scope}
          onChange={(v) => setScope(v as "all" | "mine" | "clinic")}
          options={[
            { label: "Everyone's", value: "all" },
            { label: "Mine", value: "mine" },
            { label: "Clinic-wide", value: "clinic" },
          ]}
        />
        <span className="text-[13px] text-slate-500 md:ml-auto">
          <span className="font-semibold text-slate-800">{visibleFiles.length}</span> items
        </span>
      </div>
      <Table
        columns={columns}
        dataSource={visibleFiles}
        rowKey="_id"
        loading={loading}
        scroll={{ x: 900 }}
        locale={{
          emptyText: (
            <EmptyState
              icon={<FolderOpenOutlined />}
              title={searchText || filterType !== "all" || scope !== "all" ? "No matching files" : "No files yet"}
              description="Upload a document, image or link to generate a QR code patients can scan."
              action={
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setActiveTab("upload")}>
                  Add a file
                </Button>
              }
            />
          ),
        }}
        pagination={{
          pageSize: 10,
          showSizeChanger: true,
          showTotal: (total, range) => `${range[0]}–${range[1]} of ${total}`,
          className: "!px-4",
        }}
      />
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Resources"
        title="Files & QR codes"
        subtitle="Share handouts, reports and links with patients through a scannable QR code."
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              handleResetUpload();
              setActiveTab("upload");
            }}
          >
            New file
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl bg-violet-50/70 p-4 text-[13.5px] leading-relaxed text-slate-700 ring-1 ring-violet-100">
        <Tag color="purple" className="!m-0 !rounded-full">Clinic-wide</Tag>
        <span>
          {isAdmin
            ? "Files you upload are shared with every doctor (forms, price list, clinic map, health posters). You can see and remove all files."
            : "Files from the clinic admin are shared with you. Files you upload are yours — only you and the admin can remove them."}
        </span>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "manage", label: "Library", children: library },
          { key: "upload", label: "Upload & create QR", children: uploadWizard },
        ]}
      />

      <Modal
        title="QR code"
        open={qrModalVisible}
        onCancel={() => setQrModalVisible(false)}
        centered
        width={420}
        footer={[
          <Button key="close" onClick={() => setQrModalVisible(false)}>
            Close
          </Button>,
          <Button
            key="download"
            type="primary"
            icon={<DownloadOutlined />}
            onClick={() => selectedFileForQR && handleDownloadQR(selectedFileForQR)}
          >
            Download PNG
          </Button>,
        ]}
      >
        {selectedFileForQR && (
          <div className="py-2">
            <QrPreview file={selectedFileForQR} />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default FileManager;
