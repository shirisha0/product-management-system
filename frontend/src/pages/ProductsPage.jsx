import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import ProductCard from '../components/ProductCard';
import ProductFormModal from '../components/ProductFormModal';

export default function ProductsPage() {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const loadProducts = useCallback(async (queryText = '') => {
    setLoading(true);
    setError('');
    try {
      const params = queryText ? `?search=${encodeURIComponent(queryText)}` : '';
      const data = await apiRequest(`/api/products${params}`);
      setProducts(data.products || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSave = async (formData, productId) => {
    if (productId) {
      await apiRequest(`/api/products/${productId}`, {
        method: 'PUT',
        body: formData,
      });
    } else {
      await apiRequest('/api/products', {
        method: 'POST',
        body: formData,
      });
    }
    await loadProducts(search);
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`Delete "${product.name}"?`)) return;
    try {
      await apiRequest(`/api/products/${product.id}`, { method: 'DELETE' });
      await loadProducts(search);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className={`page-shell ${isAdmin ? 'role-admin' : 'role-user'}`}>
      <Navbar />
      <main className="main-content">
        <div className="toolbar">
          <div>
            <h1>Products</h1>
          </div>
          {isAdmin && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditingProduct(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} /> Add Product
            </button>
          )}
        </div>

        <form
          className="search-bar"
          onSubmit={(e) => {
            e.preventDefault();
            loadProducts(search);
          }}
        >
          <Search size={16} />
          <input
            type="text"
            placeholder="Search products by name or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>

        {error && <div className="alert-error">{error}</div>}

        {loading ? (
          <p className="muted-text">Loading products...</p>
        ) : products.length === 0 ? (
          <p className="muted-text">No products found.</p>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isAdmin={isAdmin}
                onEdit={(p) => {
                  setEditingProduct(p);
                  setModalOpen(true);
                }}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        {modalOpen && (
          <ProductFormModal
            product={editingProduct}
            onClose={() => setModalOpen(false)}
            onSave={handleSave}
          />
        )}
      </main>
    </div>
  );
}
