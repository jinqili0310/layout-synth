/** Picture source (address or file), description, caption and crop tolerance of an image block. */
import { useState } from 'react';
import { newId } from '../ids';
import { measureUrl, prepareFile, saveLocalImage } from '../io/localImages';
import type { DocImage } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { aspectOf, aspectProblem, cropRange, defaultCropTolerance } from '../model/images';
import { LIMITS } from '../model/limits';
import { isPictureSrc } from '../theme/pictures';
import { CaptionField } from './CaptionField';
import { ImageDecor } from './ImageDecor';
import { PictureFields } from './PictureFields';

export interface ImageFieldsProps {
  block: DocImage;
  onChange(block: DocImage): void;
}

function withPicture(block: DocImage, src: string, width: number, height: number): DocImage | string {
  const aspect = aspectOf(width, height);
  const problem = aspectProblem(aspect);
  if (problem) return problem;
  return withoutUndefined({ ...block, src, aspect, cropTolerance: defaultCropTolerance(aspect) });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ImageFields({ block, onChange }: ImageFieldsProps) {
  const [address, setAddress] = useState(block.src.startsWith('local:') || block.src.startsWith('data:') || isPictureSrc(block.src) ? '' : block.src);
  const [notice, setNotice] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const range = cropRange(block.aspect);
  const crop = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;

  const apply = (result: DocImage | string): void => {
    if (typeof result === 'string') setNotice(result);
    else {
      setNotice(undefined);
      onChange(result);
    }
  };

  const applyAddress = async (): Promise<void> => {
    const src = address.trim();
    if (src === '') return;
    if (src.length > LIMITS.srcMaxChars) {
      setNotice(`That address is ${src.length} characters long; at most ${LIMITS.srcMaxChars} are allowed. Choose a file instead.`);
      return;
    }
    setBusy(true);
    try {
      const size = await measureUrl(src);
      apply(withPicture(block, src, size.width, size.height));
    } catch (error) {
      setNotice(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const applyFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setBusy(true);
    try {
      const prepared = await prepareFile(file);
      const result = withPicture(block, 'pending', prepared.width, prepared.height);
      if (typeof result === 'string') {
        setNotice(result);
        return;
      }
      const src = await saveLocalImage(newId('img'), prepared.blob);
      apply({ ...result, src });
    } catch (error) {
      setNotice(`That file could not be used: ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="image-fields">
      <PictureFields block={block} onChange={onChange} />
      <div className="field-row">
        <input
          className="input grow"
          placeholder="Image address (https://...)"
          value={address}
          aria-label="Image address"
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void applyAddress()}
        />
        <button type="button" className="btn" disabled={busy} onClick={() => void applyAddress()}>Use</button>
        <label className="btn">
          File…
          <input type="file" accept="image/*" hidden aria-label="Image file" onChange={(e) => void applyFile(e.target.files?.[0])} />
        </label>
      </div>
      <div className="field-row">
        <input
          className="input grow"
          placeholder="Description (alt text)"
          aria-label="Image description"
          maxLength={500}
          value={block.alt ?? ''}
          onChange={(e) => onChange(withoutUndefined({ ...block, alt: e.target.value === '' ? undefined : e.target.value }))}
        />
      </div>
      <CaptionField block={block} onChange={onChange} />
      {block.src !== '' && (
        <div className="field-row small">
          <span>{`Shape ${block.aspect[0]}:${block.aspect[1]}`}</span>
          <label className="grow crop">
            {`May crop up to ${crop}%`}
            <input
              type="range"
              aria-label="Crop tolerance"
              min={range.min}
              max={range.max}
              step={1}
              value={Math.max(range.min, crop)}
              onChange={(e) => onChange({ ...block, cropTolerance: Number(e.target.value) })}
            />
          </label>
        </div>
      )}
      <ImageDecor block={block} onChange={onChange} />
      {busy && <div className="hint">Loading the picture…</div>}
      {notice && <div className="problem" role="alert">{notice}</div>}
    </div>
  );
}
