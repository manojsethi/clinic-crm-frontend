import { Modal } from "antd";
import DeviceForm from "./DeviceForm";
import { Device } from "../../types";
import { useState } from "react";
import { adminService } from "../../services/api";
import useApp from "antd/es/app/useApp";

const UpdateDeviceModal = ({
  isModalVisible,
  handleOnCloseModal,
  initialValues,
  refetch,
}: {
  isModalVisible: boolean;
  handleOnCloseModal: () => void;
  initialValues: Device;
  refetch: () => void;
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { notification } = useApp();

  const handleUpdateDevice = async (values: Partial<Device>) => {
    try {
      setIsSubmitting(true);
      await adminService.updateDevice(initialValues._id, values);
      notification.success({ message: "Device updated successfully" });
      handleOnCloseModal();
      refetch();
    } catch (error: any) {
      notification.error({
        message: error?.response?.data?.msg ?? "Failed to update device",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <div>
          <div className="text-[17px] font-semibold">Edit device</div>
          <div className="text-[13px] font-normal text-slate-500">Update the device ID or display name.</div>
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
      <DeviceForm
        initialValues={initialValues}
        buttonTitle="Save changes"
        loading={isSubmitting}
        handleOnCancel={handleOnCloseModal}
        handleOnSubmit={handleUpdateDevice as any}
      />
    </Modal>
  );
};

export default UpdateDeviceModal;
