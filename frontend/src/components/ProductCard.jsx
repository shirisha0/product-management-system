import React from 'react';
import { Pencil, Trash2, ImageOff } from 'lucide-react';

export default function ProductCard({ product, isAdmin, onEdit, onDelete }) {
  return (
    <article className="product-card">
      <div className="product-image-wrap">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="product-image" />
        ) : (
          <div className="product-image-placeholder">
            <ImageOff size={28} />
            <span>No image</span>
          </div>
        )}
        <span className="category-pill">{product.category}</span>
      </div>

      <div className="product-body">
        <div className="product-header">
          <h3>{product.name}</h3>
          <span className="product-price">${Number(product.price).toFixed(2)}</span>
        </div>
        <p className="product-desc">{product.description || 'No description provided.'}</p>
        <div className="product-meta">
          <span>Stock: {product.stock}</span>
          {isAdmin && (
            <div className="card-actions">
              <button type="button" className="btn-secondary" onClick={() => onEdit(product)}>
                <Pencil size={14} /> Edit
              </button>
              <button type="button" className="btn-danger" onClick={() => onDelete(product)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
