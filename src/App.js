// src/App.js
import { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import MyNFT_ABI from './utils/MyNFT.json';
import './App.css';

//Địa chỉ hợp đồng sau khi deploy NÂNG CAO 1 (PHẢI LÀ HỢP ĐỒNG MỚI CÓ ERC721ENUMERABLE)
const contractAddress = "0x22626aa04f3d3f06138f9a1dbb60b39a4e9abe55"; 
// Dán URL metadata của SV từ Bước 1.3
const metadataURI = "https://gateway.pinata.cloud/ipfs/bafkreicfzlwo67aaxran7njegewwelmhtj7b7tjsffx6qxz5w2rjpj4edy";
// RPC URL công khai để đọc dữ liệu
const rpcUrl = "https://ethereum-sepolia-rpc.publicnode.com";


function App() {
  const [walletAddress, setWalletAddress] = useState(null);
  const [mintingStatus, setMintingStatus] = useState(null);
  const [txHash, setTxHash] = useState(null);
  const [searchTokenId, setSearchTokenId] = useState(""); 
  const [nftInfo, setNftInfo] = useState(null); 
  const [searchStatus, setSearchStatus] = useState(""); 
  const [userCollection, setUserCollection] = useState([]);
  const [collectionStatus, setCollectionStatus] = useState("");

  async function connectWallet() {
    if (typeof window.ethereum !== 'undefined') {
      try {
        const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
        setWalletAddress(accounts[0]);
      } catch (error) {
        console.error('User denied account access', error);
      }
    } else {
      console.log('Please install MetaMask!');
      alert('Please install MetaMask!');
    }
  }

  const fetchUserCollection = useCallback(async () => {
    if (!walletAddress) return;

    console.log("Fetching user collection...");
    setCollectionStatus("Đang tải bộ sưu tập của bạn...");
    setUserCollection([]); 

    try {
      const provider = new ethers.providers.JsonRpcProvider(rpcUrl);
      const nftContract = new ethers.Contract(contractAddress, MyNFT_ABI, provider);

      const balanceBN = await nftContract.balanceOf(walletAddress);
      const balance = balanceBN.toNumber();

      if (balance === 0) {
        setCollectionStatus("Bạn chưa sở hữu NFT nào trong bộ sưu tập này.");
        return;
      }

      setCollectionStatus(`Đã tìm thấy ${balance} NFT. Đang tải metadata...`);

      let collection = [];
      for (let i = 0; i < balance; i++) {
        try {
          const tokenIdBN = await nftContract.tokenOfOwnerByIndex(walletAddress, i);
          const tokenId = tokenIdBN.toNumber();

          const tokenURI = await nftContract.tokenURI(tokenId);

          if (!tokenURI || !tokenURI.startsWith("http")) {
            console.warn(`Token ID ${tokenId} có URI không hợp lệ: "${tokenURI}"`);
            continue;
          }
          
          const response = await fetch(tokenURI);
          if (!response.ok) {
            console.warn(`Không thể tải metadata cho Token ID ${tokenId} (HTTP ${response.status})`);
            continue;
          }

          const metadata = await response.json();

          collection.push({
            name: metadata.name,
            description: metadata.description,
            image: metadata.image.replace("ipfs://", "https://gateway.pinata.cloud/ipfs/")
          });

        } catch (tokenError) {
          console.error(`Lỗi khi xử lý 1 token (index ${i}):`, tokenError.message);
          continue; 
        }
      }
      setUserCollection(collection); // Cập nhật state với các token hợp lệ
      
      // Cập nhật trạng thái cuối cùng
      if (collection.length === 0 && balance > 0) {
        setCollectionStatus(`Đã tìm thấy ${balance} NFT, nhưng không thể tải metadata (có thể do URI bị lỗi).`);
      } else {
        setCollectionStatus(`Đã tải thành công ${collection.length} / ${balance} NFT.`);
      }

    } catch (error) {
      console.error('Lỗi nghiêm trọng khi tải bộ sưu tập:', error);
      setCollectionStatus(`Đã xảy ra lỗi khi tải bộ sưu tập: ${error.message}`);
    }
  }, [walletAddress]); 

  useEffect(() => {
    if (walletAddress) {
      fetchUserCollection();
    } else {
      setUserCollection([]);
      setCollectionStatus("");
    }
  }, [walletAddress, fetchUserCollection]);


  async function handleMint() {
    if (!walletAddress) {
      alert("Please connect your wallet first.");
      return;
    }
    
    if (typeof window.ethereum !== 'undefined') {
      const provider = new ethers.providers.Web3Provider(window.ethereum);
      const signer = provider.getSigner();
      const nftContract = new ethers.Contract(contractAddress, MyNFT_ABI, signer);

      try {
        setMintingStatus('Minting... Vui lòng xác nhận giao dịch trên MetaMask.');
        setTxHash(null);
        const mintFee = ethers.utils.parseEther("0.01"); 
        const tx = await nftContract.safeMint(walletAddress, metadataURI, {
          value: mintFee 
        });
        setMintingStatus('Đang chờ giao dịch được xác nhận...');
        await tx.wait();
        
        setMintingStatus('Mint thành công! Đang làm mới bộ sưu tập...');
        setTxHash(tx.hash);

        await fetchUserCollection();
        setMintingStatus('Mint thành công! Bộ sưu tập đã được cập nhật.');

      } catch (error) {
        console.error('Minting failed:', error);
        setMintingStatus(`Mint thất bại: ${error.data ? error.data.message : error.message}`);
      }
    }
  }

  async function handleTokenSearch() {
    if (!searchTokenId || isNaN(parseInt(searchTokenId))) {
      setSearchStatus("Vui lòng nhập một Token ID hợp lệ.");
      setNftInfo(null);
      return;
    }

    setNftInfo(null);
    setSearchStatus("Đang tải thông tin Token...");

    try {
      const provider = new ethers.providers.JsonRpcProvider(rpcUrl);
      const nftContract = new ethers.Contract(contractAddress, MyNFT_ABI, provider);
      const uri = await nftContract.tokenURI(parseInt(searchTokenId));
      
      if (!uri || !uri.startsWith("http")) {
         throw new Error("Token này có URI không hợp lệ hoặc bị rỗng.");
      }

      const response = await fetch(uri);
      if (!response.ok) {
        throw new Error("Không thể tải metadata từ IPFS.");
      }
      const metadata = await response.json();
      setNftInfo(metadata);
      setSearchStatus("Tải thành công!");

    } catch (error) {
      console.error('Tìm kiếm thất bại:', error);
      setSearchStatus(`Lỗi: ${error.message}`);
      setNftInfo(null);
    }
  }

  // Giao diện cơ bản
  return (
    <div className="App">
      <header className="App-header">
        <h1>My NFT DApp</h1>
        
        <button onClick={connectWallet} className="connect-button">
          {walletAddress 
            ? `Connected: ${walletAddress.substring(0, 6)}...${walletAddress.substring(38)}` 
            : 'Connect Wallet'}
        </button>

        {walletAddress && (
          <div className="mint-container">
            <button onClick={handleMint} className="mint-button">
              Mint My NFT (0.01 ETH)
            </button>
            {mintingStatus && <p className="status-text">{mintingStatus}</p>}
            {txHash && (
              <p className="tx-link">
                Xem giao dịch: 
                <a href={`https://sepolia.etherscan.io/tx/${txHash}`} target="_blank" rel="noopener noreferrer">
                  Etherscan
                </a>
              </p>
            )}
          </div>
        )}

        <div className="search-container">
          <h2 className="search-title">Xem thông tin NFT</h2>
          <div className="search-box">
            <input
                type="text"
                placeholder="Nhập Token ID (ví dụ: 0)"
                className="search-input"
                value={searchTokenId}
                onChange={(e) => setSearchTokenId(e.target.value)}
            />
            <button onClick={handleTokenSearch} className="search-button">
                Tìm
            </button>
          </div>
          {searchStatus && <p className="status-text">{searchStatus}</p>}
          {nftInfo && (
            <div className="nft-card">
              <h3 className="nft-name">{nftInfo.name}</h3>
              <img 
                src={nftInfo.image.replace("ipfs://", "https://gateway.pinata.cloud/ipfs/")} 
                alt={nftInfo.name} 
                className="nft-image" 
              />
              <p className="nft-description">{nftInfo.description}</p>
            </div>
          )}
        </div>

        {walletAddress && (
          <div className="collection-container">
            <h2 className="collection-title">Bộ sưu tập của bạn</h2>
            
            <button onClick={fetchUserCollection} className="refresh-button">
              Tải lại bộ sưu tập
            </button>

            {collectionStatus && <p className="status-text">{collectionStatus}</p>}

            {userCollection.length > 0 && (
              <div className="nft-grid">
                {userCollection.map((nft, index) => (
                  <div key={index} className="nft-card-small">
                    <img src={nft.image} alt={nft.name} className="nft-image-small" />
                    <h3 className="nft-name-small">{nft.name}</h3>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </header>
    </div>
  );
}

export default App;

