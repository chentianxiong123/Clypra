import React from "react";
import { ImagePlus, Video, X } from "lucide-react";

interface FeedbackDialogProps {
  onClose: () => void;
}

export function FeedbackDialog({ onClose }: FeedbackDialogProps) {
  const [type, setType] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [request, setRequest] = React.useState("");
  const [contact, setContact] = React.useState("");

  return (
    <div className="feedback-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="feedback-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="feedback-header">
          <h2 id="feedback-title">意见反馈</h2>
          <button type="button" aria-label="关闭反馈" title="关闭" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="feedback-body">
          <h3>新增留言</h3>
          <label className="feedback-field">
            <span><i>*</i>问题类型</span>
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">请选择相关业务问题类型</option>
              <option value="编辑器">编辑器</option>
              <option value="素材库">素材库</option>
              <option value="导入导出">导入导出</option>
              <option value="其他">其他</option>
            </select>
          </label>
          <label className="feedback-field feedback-field-area">
            <span><i>*</i>问题描述</span>
            <textarea
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="请您描述具体问题，如有凭证，请上传相关图片或视频，以便客服为您核实处理"
            />
            <em>{description.length} / 500</em>
          </label>
          <label className="feedback-field feedback-field-area">
            <span><i>*</i>您的诉求</span>
            <textarea
              value={request}
              maxLength={200}
              onChange={(event) => setRequest(event.target.value)}
              placeholder="请输入您的诉求"
            />
            <em>{request.length} / 200</em>
          </label>
          <label className="feedback-field">
            <span>联系方式</span>
            <input value={contact} onChange={(event) => setContact(event.target.value)} placeholder="请输入联系方式" />
          </label>
          <div className="feedback-uploads">
            <button type="button" title="上传图片" aria-label="上传图片">
              <ImagePlus size={18} />
              <small>上传图片<br />(0/6)</small>
            </button>
            <span>支持 jpg/png，单一文件大小 20MB 以内</span>
            <button type="button" title="上传视频" aria-label="上传视频">
              <Video size={18} />
              <small>上传视频<br />(0/6)</small>
            </button>
            <span>支持 mp4 视频，单一文件大小 200MB 以内</span>
          </div>
          <button type="button" className="feedback-submit" disabled={!type || !description || !request}>
            提交留言
          </button>
        </div>
      </section>
    </div>
  );
}
