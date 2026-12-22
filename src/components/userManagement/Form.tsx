import { Button, Form, Input } from "antd";
import { useForm } from "antd/es/form/Form";
import { UserOutlined, LockOutlined, CrownOutlined, MedicineBoxOutlined, IdcardOutlined } from "@ant-design/icons";
import { User, UserManagementRequest } from "../../types";
import { roleMeta } from "../../utils/format";

const roleIcons: Record<string, React.ReactNode> = {
  doctor: <MedicineBoxOutlined />,
  staff: <IdcardOutlined />,
  admin: <CrownOutlined />,
};

/** Card-style role picker; works as a controlled antd Form field. */
const RoleCards = ({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (v: string) => void;
}) => (
  <div role="radiogroup" className="grid w-full grid-cols-3 gap-2">
    {(["doctor", "staff", "admin"] as const).map((r) => {
      const active = value === r;
      return (
        <button
          type="button"
          role="radio"
          aria-checked={active}
          key={r}
          onClick={() => onChange?.(r)}
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 p-3 text-center transition ${
            active
              ? "border-teal-500 bg-teal-50 text-teal-800"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          <span className="text-xl">{roleIcons[r]}</span>
          <span className="text-[13.5px] font-semibold">{roleMeta[r].label}</span>
        </button>
      );
    })}
  </div>
);

const UserManagementForm = ({
  handleOnSubmit,
  handleOnCancel,
  loading,
  buttonTitle = "Submit",
  hidePassword,
  initialValues,
}: {
  handleOnSubmit: (val: UserManagementRequest) => void;
  handleOnCancel: () => void;
  loading?: boolean;
  buttonTitle: string;
  initialValues?: User;
  hidePassword?: boolean;
}) => {
  const [form] = useForm();
  const selectedRole = Form.useWatch("role", form);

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
        name="role"
        label="Role"
        rules={[{ required: true, message: "Choose a role" }]}
      >
        <RoleCards />
      </Form.Item>
      {selectedRole && (
        <div className="-mt-3 mb-5 text-[12.5px] text-slate-500">{roleMeta[selectedRole]?.description}</div>
      )}

      <Form.Item
        name="username"
        label="Username"
        extra="Used to sign in. Doctors are shown as “Dr. username”."
        rules={[
          { required: true, message: "Enter a username" },
          { min: 3, message: "At least 3 characters" },
        ]}
      >
        <Input prefix={<UserOutlined className="!text-slate-400" />} placeholder="e.g. sharma" autoComplete="off" />
      </Form.Item>

      {!hidePassword && (
        <Form.Item
          name="password"
          label="Password"
          rules={[
            { required: true, message: "Enter a password" },
            { min: 8, message: "At least 8 characters" },
          ]}
        >
          <Input.Password
            prefix={<LockOutlined className="!text-slate-400" />}
            placeholder="Minimum 6 characters"
            autoComplete="new-password"
          />
        </Form.Item>
      )}

      <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-5">
        <Button onClick={handleOnCancel}>Cancel</Button>
        <Button loading={loading} type="primary" htmlType="submit">
          {buttonTitle}
        </Button>
      </div>
    </Form>
  );
};

export default UserManagementForm;
