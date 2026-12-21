import { Modal } from "antd";
import { useState } from "react";
import UserManagementForm from "./Form";
import { adminService } from "../../services/api";
import useApp from "antd/es/app/useApp";
import { UserManagementRequest } from "../../types";

const AddUserModal = ({
  isModalVisible,
  handleOnCloseModal,
  refetch,
}: {
  isModalVisible: boolean;
  handleOnCloseModal: () => void;
  refetch: () => void;
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { notification } = useApp();

  const handleCreateNewUser = async (values: UserManagementRequest) => {
    try {
      setIsSubmitting(true);
      await adminService.createUser(values);
      notification.success({ message: "User created successfully" });
      handleOnCloseModal();
      refetch();
    } catch (error: any) {
      notification.error({
        message: error?.response?.data?.msg || "Failed to create user",
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  return (
    <Modal
      title={
        <div>
          <div className="text-[17px] font-semibold">Add a team member</div>
          <div className="text-[13px] font-normal text-slate-500">They can sign in right away with these credentials.</div>
        </div>
      }
      open={isModalVisible}
      onCancel={() => {
        handleOnCloseModal();
      }}
      footer={null}
      width={520}
      destroyOnHidden
      centered
    >
      <UserManagementForm
        loading={isSubmitting}
        buttonTitle="Add member"
        handleOnCancel={handleOnCloseModal}
        handleOnSubmit={handleCreateNewUser}
      />
    </Modal>
  );
};

export default AddUserModal;
