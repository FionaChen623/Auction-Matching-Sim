import React, { useState, useEffect } from 'react';
import { getAdminAccounts, getAdminSymbols, resetDemo } from './api';

export default function AdminConsole() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [symbols, setSymbols] = useState<any[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accList, symList] = await Promise.all([
        getAdminAccounts(),
        getAdminSymbols(),
      ]);
      setAccounts(accList);
      setSymbols(symList);
    } catch (error) {
      console.error('Failed to fetch admin data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetDemo();
      await fetchData();
      setSelectedAccount(null);
    } catch (error) {
      console.error('Failed to reset:', error);
    } finally {
      setResetting(false);
    }
  };

  const totalCash = accounts.reduce((sum, a) => sum + a.cash_available, 0);
  const totalFrozenCash = accounts.reduce((sum, a) => sum + (a.cash_frozen || 0), 0);
  const totalPositionValue = accounts.reduce((sum, a) => sum + a.total_position_value, 0);
  const totalFrozenPositionValue = accounts.reduce((sum, a) => sum + (a.frozen_position_value || 0), 0);
  const totalAssets = totalCash + totalFrozenCash + totalPositionValue + totalFrozenPositionValue;
  const totalShares = symbols.reduce((sum, s) => sum + s.total_shares, 0);

  const selectedAcc = accounts.find(a => a.account_id === selectedAccount);

  if (loading) {
    return <div className="admin-console"><div className="loading">Loading...</div></div>;
  }

  return (
    <div className="admin-console">
      <header className="admin-header">
        <h1>Data Console - Account & Position Management</h1>
        <div className="header-actions">
          <button
            className="reset-btn"
            onClick={handleReset}
            disabled={resetting}
          >
            {resetting ? 'Resetting...' : 'Reset All Data'}
          </button>
        </div>
      </header>

      <div className="admin-content">
        <div className="admin-summary">
          <div className="summary-card">
            <div className="summary-label">Total Accounts</div>
            <div className="summary-value">{accounts.length}</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Total Symbols</div>
            <div className="summary-value">{symbols.length}</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Total Shares in Circulation</div>
            <div className="summary-value">{totalShares.toLocaleString()}</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Available Cash</div>
            <div className="summary-value">¥{totalCash.toLocaleString()}</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Frozen Cash</div>
            <div className="summary-value">¥{totalFrozenCash.toLocaleString()}</div>
          </div>
          <div className="summary-card highlight">
            <div className="summary-label">Total Assets (All Accounts)</div>
            <div className="summary-value">¥{totalAssets.toLocaleString()}</div>
          </div>
        </div>

        <div className="admin-main">
          <div className="admin-left">
            <div className="panel">
              <h2>Symbol Circulation</h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Shares in Circulation</th>
                    <th>Holders</th>
                  </tr>
                </thead>
                <tbody>
                  {symbols.map((s) => (
                    <tr key={s.symbol}>
                      <td className="symbol-cell">{s.symbol}</td>
                      <td>{s.total_shares.toLocaleString()}</td>
                      <td>{s.holder_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="panel">
              <h2>Account List</h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Account ID</th>
                    <th>Available Cash</th>
                    <th>Frozen Cash</th>
                    <th>Position Value</th>
                    <th>Total Assets</th>
                    <th>Positions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr
                      key={acc.account_id}
                      className={selectedAccount === acc.account_id ? 'selected' : ''}
                      onClick={() => setSelectedAccount(acc.account_id)}
                    >
                      <td className="account-id">{acc.account_id}</td>
                      <td>¥{acc.cash_available.toLocaleString()}</td>
                      <td>¥{(acc.cash_frozen || 0).toLocaleString()}</td>
                      <td>¥{acc.total_position_value.toLocaleString()}</td>
                      <td className="total-assets">¥{acc.total_assets.toLocaleString()}</td>
                      <td>{acc.position_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="admin-right">
            <div className="panel">
              <h2>
                Account Detail
                {selectedAcc && <span className="sub-title">{selectedAcc.account_id}</span>}
              </h2>
              {selectedAcc ? (
                <div className="account-detail">
                  <div className="detail-section">
                    <h3>Cash Overview</h3>
                    <div className="detail-row">
                      <span className="detail-label">Available Cash</span>
                      <span className="detail-value cash">¥{selectedAcc.cash_available.toLocaleString()}</span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">Frozen Cash</span>
                      <span className="detail-value">¥{(selectedAcc.cash_frozen || 0).toLocaleString()}</span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">Position Value</span>
                      <span className="detail-value">¥{selectedAcc.total_position_value.toLocaleString()}</span>
                    </div>
                    <div className="detail-row total">
                      <span className="detail-label">Total Assets</span>
                      <span className="detail-value highlight">¥{selectedAcc.total_assets.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Position Details</h3>
                    {selectedAcc.positions.length > 0 ? (
                      <table className="data-table compact">
                        <thead>
                          <tr>
                            <th>Symbol</th>
                            <th>Available Qty</th>
                            <th>Frozen Qty</th>
                            <th>Market Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedAcc.positions.map((p: any) => {
                            const priceMap: Record<string, number> = {
                              '600519': 1800,
                              '000001': 15,
                              '000858': 150,
                            };
                            const price = priceMap[p.symbol] || 100;
                            const totalQty = (p.quantity || 0) + (p.quantity_frozen || 0);
                            return (
                              <tr key={p.symbol}>
                                <td className="symbol-cell">{p.symbol}</td>
                                <td>{(p.quantity || 0).toLocaleString()}</td>
                                <td>{(p.quantity_frozen || 0).toLocaleString()}</td>
                                <td>¥{(totalQty * price).toLocaleString()}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="empty-text">No positions</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="empty-text">Select an account to view details</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
