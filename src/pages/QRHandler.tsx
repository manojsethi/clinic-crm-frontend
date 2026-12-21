import React, { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Spin, Button, Tag, message, Image } from 'antd';
import {
  LinkOutlined,
  PictureOutlined,
  DownloadOutlined,
  FileTextOutlined,
  FileExclamationOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { PublicShell, CenterCard } from '../components/ui';
import { formatBytes } from '../utils/format';
import { fileManagerService } from '../services/api';
import type { FileItem } from '../types';


export const QRHandler: React.FC = () => {
  const { fileId } = useParams<{ fileId: string }>();
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<FileItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const imageUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (fileId) {
      handleFileAccess(fileId);
    } else {
      setError('Invalid QR code');
      setLoading(false);
    }

    // Cleanup image URL on unmount
    
  }, [fileId]);

  const handleFileAccess = async (id: string) => {
    // Prevent multiple calls if already loading
    // if (loading) return;
    
    try {
      setLoading(true);
      const response = await fileManagerService.accessFileByQR(id);
      
      if (response.success && response.file) {
        setFile(response.file);
        
        // If it's an image file, get the image URL
        if (response.file.type === 'image') {
          try {
            const imageBlob = await fileManagerService.downloadFileByQR(id);
            const newImageUrl = URL.createObjectURL(imageBlob);
            setImageUrl(newImageUrl);
            imageUrlRef.current = newImageUrl;
          } catch (imageError) {
            console.error('Error loading image:', imageError);
            message.warning('Could not load image preview');
          }
        }
        
        // If it's a URL type file, automatically redirect immediately
        if (response.file.type === 'url' && response.file.url && response.file.url.trim() !== '') {
          message.success(`Redirecting to: ${response.file.name}`);
          // Redirect immediately without showing details
          window.open(response.file.url, '_blank');
          return; // Exit early to prevent showing the details page
        } else if (response.file.type === 'url' && (!response.file.url || response.file.url.trim() === '')) {
          // URL file but no valid URL
          setError('This file contains an invalid or empty URL');
          return;
        }
      } else {
        setError(response.message || 'File not found');
      }
    } catch (error) {
      console.error('Error accessing file:', error);
      setError('Failed to access file. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenUrl = () => {
    if (file?.url) {
      window.open(file.url, '_blank');
    }
  };

  const handleDownload = async () => {
    if (!file) return;
    
    try {
      setDownloading(true);
      const blob = await fileManagerService.downloadFileByQR(fileId ?? file._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      message.success('File downloaded successfully');
    } catch (error) {
      console.error('Download error:', error);
      message.error('Failed to download file');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <PublicShell>
        <CenterCard icon={<Spin />} title="Opening file…" description="Fetching the shared document." />
      </PublicShell>
    );
  }

  // URL files open in a new tab straight away
  if (file?.type === "url" && file?.url && file.url.trim() !== "") {
    return (
      <PublicShell>
        <CenterCard
          icon={<LinkOutlined />}
          title="Opening link…"
          description={<>We've opened <b>{file.name}</b> in a new tab.</>}
        >
          <Button type="primary" size="large" block icon={<LinkOutlined />} onClick={handleOpenUrl}>
            Didn't open? Tap here
          </Button>
        </CenterCard>
      </PublicShell>
    );
  }

  if (error || !file) {
    return (
      <PublicShell>
        <CenterCard
          icon={<FileExclamationOutlined />}
          tone="rose"
          title="File not available"
          description={error || "The requested file could not be found. It may have been removed."}
        />
      </PublicShell>
    );
  }

  const typeMeta = {
    image: { icon: <PictureOutlined />, label: "Image", tone: "bg-blue-50 text-blue-700 ring-blue-100" },
    url: { icon: <LinkOutlined />, label: "Link", tone: "bg-teal-50 text-teal-700 ring-teal-100" },
    file: { icon: <FileTextOutlined />, label: "Document", tone: "bg-amber-50 text-amber-700 ring-amber-100" },
  }[file.type];

  return (
    <PublicShell>
      <div className="mx-auto max-w-2xl px-4 py-10 animate-fade-up">
        <div className="surface overflow-hidden">
          {file.type === "image" && imageUrl ? (
            <div className="flex justify-center bg-slate-50 p-4">
              <Image
                src={imageUrl}
                alt={file.name}
                className="rounded-xl"
                style={{ maxHeight: 420, objectFit: "contain" }}
                preview={{ mask: "Tap to enlarge" }}
              />
            </div>
          ) : (
            <div className="flex justify-center bg-gradient-to-br from-slate-50 to-teal-50/60 py-12">
              <div className={`flex h-20 w-20 items-center justify-center rounded-3xl text-4xl ring-1 ${typeMeta.tone}`}>
                {typeMeta.icon}
              </div>
            </div>
          )}

          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${typeMeta.tone}`}>
                {typeMeta.icon} {typeMeta.label}
              </span>
              <span className="text-xs text-slate-400">
                Shared {dayjs(file.createdAt).format("D MMM YYYY")}
                {file.size ? ` · ${formatBytes(file.size)}` : ""}
              </span>
            </div>
            <h1 className="m-0 mt-3 break-words text-[24px] font-bold tracking-tight text-slate-900">
              {file.name}
            </h1>
            {file.description && (
              <p className="m-0 mt-2 text-[15px] leading-relaxed text-slate-600">{file.description}</p>
            )}

            {file.tags && file.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {file.tags.map((tag) => (
                  <Tag key={tag} className="!m-0 !rounded-full">
                    {tag}
                  </Tag>
                ))}
              </div>
            )}

            <div className="mt-7">
              {file.type === "url" ? (
                <Button type="primary" size="large" block icon={<LinkOutlined />} onClick={handleOpenUrl}>
                  Open link
                </Button>
              ) : (
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<DownloadOutlined />}
                  onClick={handleDownload}
                  loading={downloading}
                  className="!h-12"
                >
                  Download {file.type === "image" ? "image" : "file"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
};
