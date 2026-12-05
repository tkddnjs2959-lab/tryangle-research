'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import styles from '../admin.module.css';

const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 300_000;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
}

export default function OptimizedStudentPhotoField({ name = 'photo', currentUrl = null }: {
  name?: string;
  currentUrl?: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const previewObjectUrl = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl);
  const [message, setMessage] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!previewObjectUrl.current) setPreview(currentUrl);
  }, [currentUrl]);

  useEffect(() => () => {
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
  }, []);

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setMessage('');
    if (!file) {
      setPreview(currentUrl);
      return;
    }
    if (!ACCEPTED_TYPES.has(file.type)) {
      event.currentTarget.value = '';
      setPreview(currentUrl);
      setMessage('JPG, PNG, WebP 사진만 첨부할 수 있습니다.');
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      event.currentTarget.value = '';
      setPreview(currentUrl);
      setMessage('원본 사진은 10MB 이하로 선택해주세요.');
      return;
    }

    setProcessing(true);
    try {
      const bitmap = await createImageBitmap(file);
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 80_000_000) {
        bitmap.close();
        throw new Error('사진 해상도가 너무 큽니다.');
      }

      let optimized: Blob | null = null;
      for (const maxSide of [800, 640, 512]) {
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('사진을 변환할 수 없습니다.');
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.82, 0.72, 0.62]) {
          const blob = await canvasBlob(canvas, quality);
          if (blob && blob.size <= MAX_OUTPUT_BYTES) {
            optimized = blob;
            break;
          }
        }
        if (optimized) break;
      }
      bitmap.close();
      if (!optimized) throw new Error('사진을 300KB 이하로 줄이지 못했습니다. 다른 사진을 선택해주세요.');

      const data = new DataTransfer();
      data.items.add(new File([optimized], 'student-photo.webp', { type: 'image/webp' }));
      if (input.current) input.current.files = data.files;
      if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
      previewObjectUrl.current = URL.createObjectURL(optimized);
      setPreview(previewObjectUrl.current);
      setMessage(`최적화 완료 · ${Math.max(1, Math.round(optimized.size / 1024))}KB`);
    } catch (error) {
      if (input.current) input.current.value = '';
      setPreview(currentUrl);
      setMessage(error instanceof Error ? error.message : '사진을 변환하지 못했습니다.');
    } finally {
      setProcessing(false);
    }
  }

  return <div className={styles.studentPhotoField}>
    <span className={styles.studentPhotoLabel}>학생 사진 (선택)</span>
    <div className={styles.studentPhotoPreview}>
      {preview ? <img src={preview} alt="학생 사진 미리보기" /> : <span aria-hidden="true">사진 없음</span>}
      <label className={styles.studentPhotoChoose}>
        사진 선택
        <input ref={input} type="file" name={name} accept="image/jpeg,image/png,image/webp" onChange={onChange} />
      </label>
    </div>
    <small>JPG·PNG·WebP 원본 10MB 이하 · 저장 전 800px 이하 WebP로 자동 축소 · 최대 300KB{processing ? ' · 변환 중…' : ''}</small>
    {message && <small role="status">{message}</small>}
  </div>;
}
