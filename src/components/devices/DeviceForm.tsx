import { Button, Form, Input } from "antd";
import { useForm } from "antd/es/form/Form";
import { NumberOutlined, TabletOutlined } from "@ant-design/icons";
import { Device, DeviceRequest } from "../../types";

const DeviceForm = ({
  handleOnSubmit,
  handleOnCancel,
  loading,
  buttonTitle = "Submit",
  initialValues,
}: {
  handleOnSubmit: (val: DeviceRequest) => void;
  handleOnCancel: () => void;
  loading?: boolean;
  buttonTitle?: string;
  initialValues?: Partial<Device>;
}) => {
  const [form] = useForm();

  return (
    <Form
      initialValues={initialValues}
      form={form}
      layout="vertical"
      onFinish={handleOnSubmit}
      requiredMark={false}
      size="large"
      className="!pt-2"
    >
      <Form.Item
        name="deviceId"
        label="Device ID"
        extra="A short unique code, e.g. the label stuck on the tablet."
        rules={[
          { required: true, message: "Enter a device ID" },
          { max: 50, message: "Max 50 characters" },
        ]}
      >
        <Input
          prefix={<NumberOutlined className="!text-slate-400" />}
          placeholder="e.g. TAB-01"
          maxLength={50}
        />
      </Form.Item>

      <Form.Item
        name="deviceName"
        label="Display name"
        extra="Where it is — shown to staff when starting a session."
        rules={[{ required: true, message: "Enter a device name" }]}
      >
        <Input
          prefix={<TabletOutlined className="!text-slate-400" />}
          placeholder="e.g. Reception tablet, Room 2"
        />
      </Form.Item>

      <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-5">
        <Button onClick={handleOnCancel}>Cancel</Button>
        <Button loading={loading} type="primary" htmlType="submit">
          {buttonTitle}
        </Button>
      </div>
    </Form>
  );
};

export default DeviceForm;
