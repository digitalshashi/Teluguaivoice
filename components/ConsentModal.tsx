import React, { useState } from 'react';
import { TELUGU_LABELS } from '../constants';
import { ShieldAlert, CheckSquare, X } from 'lucide-react';

interface ConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
}

export const ConsentModal: React.FC<ConsentModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Consent Required"
}) => {
  const [isChecked, setIsChecked] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-fade-in">
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center gap-2 text-amber-600">
            <ShieldAlert size={24} />
            <h2 className="text-xl font-bold font-telugu">{title}</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
          <p className="text-amber-800 text-sm font-medium mb-2 font-telugu">
            {TELUGU_LABELS.publicFigureWarning}
          </p>
          <p className="text-xs text-amber-700">
            Impersonating public figures without permission is strictly prohibited.
          </p>
        </div>

        <label className="flex items-start gap-3 cursor-pointer group mb-6">
          <div className="relative flex items-center">
            <input
              type="checkbox"
              className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-gray-300 transition-all checked:border-indigo-600 checked:bg-indigo-600"
              checked={isChecked}
              onChange={(e) => setIsChecked(e.target.checked)}
            />
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100">
              <CheckSquare size={14} />
            </div>
          </div>
          <span className="text-sm text-gray-700 font-telugu leading-tight pt-0.5">
            {TELUGU_LABELS.consentCheckbox}
          </span>
        </label>

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!isChecked}
            className={`px-4 py-2 text-sm font-bold text-white rounded-lg transition-all font-telugu
              ${isChecked ? 'bg-indigo-600 hover:bg-indigo-700 shadow-md' : 'bg-gray-300 cursor-not-allowed'}`}
          >
            నిర్ధారించండి (Confirm)
          </button>
        </div>
      </div>
    </div>
  );
};