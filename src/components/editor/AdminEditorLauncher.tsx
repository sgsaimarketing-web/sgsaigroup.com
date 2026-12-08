import React from 'react';
import { Sliders } from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext.tsx';

export const AdminEditorLauncher: React.FC = () => {
  const { canUseEditor, toggleEditor } = useSiteContent();

  if (!canUseEditor) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={toggleEditor}
      title="Private Website Content & Design Editor (Ctrl+Shift+E)"
      aria-label="Private Website Content & Design Editor"
      className="p-2 rounded text-[#475569] hover:text-[#94A3B8] transition cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
    >
      <Sliders className="size-3.5 text-[#2563EB]" aria-hidden="true" />
    </button>
  );
};
