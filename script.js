class CollageCreator {
    constructor() {
        this.photos = [];
        this.draggedPhoto = null;
        this.resizingPhoto = null;
        this.dragOffset = { x: 0, y: 0 };
        this.resizeDirection = 1; // 1 para crescer, -1 para diminuir
        this.resizeInterval = null;
        this.resizeSpeed = 2; // pixels por frame
        this.longPressTimer = null;
        this.longPressDelay = 300; // ms para considerar um clique longo
        this.currentZIndex = 100; // Base z-index for photos
        this.clickStartTime = 0;
        this.hasMoved = false;
        this.init();
    }

    init() {
        this.setupElements();
        this.setupEventListeners();
        this.loadPolaroidSettings();
    }

    loadPolaroidSettings() {
        // Lê as variáveis CSS para manter consistência entre web e PNG
        const computedStyle = getComputedStyle(document.documentElement);
        
        this.polaroidSettings = {
            borderSize: parseInt(computedStyle.getPropertyValue('--polaroid-border-size')),
            borderColor: computedStyle.getPropertyValue('--polaroid-border-color').trim(),
            borderRadius: parseInt(computedStyle.getPropertyValue('--polaroid-border-radius')),
            shadowColor: computedStyle.getPropertyValue('--polaroid-shadow-color').trim(),
            shadowBlur: parseInt(computedStyle.getPropertyValue('--polaroid-shadow-blur')),
            shadowOffsetX: parseInt(computedStyle.getPropertyValue('--polaroid-shadow-offset-x')),
            shadowOffsetY: parseInt(computedStyle.getPropertyValue('--polaroid-shadow-offset-y'))
        };
        
        console.log('Configurações Polaroid carregadas:', this.polaroidSettings);
    }

    setupElements() {
        this.dropZoneOverlay = document.getElementById('dropZoneOverlay');
        this.fileInput = document.getElementById('fileInput');
        this.collageContainer = document.getElementById('collageContainer');
        this.clearBtn = document.getElementById('clearBtn');
        this.downloadBtn = document.getElementById('downloadBtn');
        this.shuffleBtn = document.getElementById('shuffleBtn');
        this.canvas = document.getElementById('collageCanvas');
        this.ctx = this.canvas.getContext('2d');

        // Modal elements
        this.qualityModal = document.getElementById('qualityModal');
        this.closeModalBtn = document.getElementById('closeModalBtn');
        this.qualityBtns = document.querySelectorAll('.btn-quality');
    }

    setupEventListeners() {
        // Container unified drop zone events
        this.collageContainer.addEventListener('click', (e) => {
            if (e.target === this.collageContainer || e.target === this.dropZoneOverlay) {
                this.fileInput.click();
            }
        });
        
        this.collageContainer.addEventListener('dragover', this.handleDragOver.bind(this));
        this.collageContainer.addEventListener('dragleave', this.handleDragLeave.bind(this));
        this.collageContainer.addEventListener('drop', this.handleDrop.bind(this));

        // File input
        this.fileInput.addEventListener('change', this.handleFileSelect.bind(this));

        // Control buttons
        this.clearBtn.addEventListener('click', this.clearCollage.bind(this));
        this.downloadBtn.addEventListener('click', this.openDownloadModal.bind(this));
        this.shuffleBtn.addEventListener('click', this.shufflePhotos.bind(this));

        // Modal events
        this.closeModalBtn.addEventListener('click', this.closeDownloadModal.bind(this));
        this.qualityBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const scale = parseInt(e.target.dataset.quality);
                this.closeDownloadModal();
                this.downloadCollage(scale);
            });
        });

        // Close modal when clicking outside
        this.qualityModal.addEventListener('click', (e) => {
            if (e.target === this.qualityModal) {
                this.closeDownloadModal();
            }
        });

        // Mouse events for photo dragging and resizing
        this.collageContainer.addEventListener('mousedown', this.handleMouseDown.bind(this));
        document.addEventListener('mousemove', this.handleMouseMove.bind(this));
        document.addEventListener('mouseup', this.handleMouseUp.bind(this));

        // Prevent default drag behavior
        document.addEventListener('dragover', e => e.preventDefault());
        document.addEventListener('drop', e => e.preventDefault());
    }

    handleDragOver(e) {
        e.preventDefault();
        this.dropZoneOverlay.classList.add('drag-over');
    }

    handleDragLeave(e) {
        e.preventDefault();
        // Only remove if actually leaving the container
        if (!this.collageContainer.contains(e.relatedTarget)) {
            this.dropZoneOverlay.classList.remove('drag-over');
        }
    }

    handleDrop(e) {
        e.preventDefault();
        this.dropZoneOverlay.classList.remove('drag-over');
        const files = Array.from(e.dataTransfer.files);
        this.processFiles(files);
    }

    handleFileSelect(e) {
        const files = Array.from(e.target.files);
        this.processFiles(files);
    }

    processFiles(files) {
        const imageFiles = files.filter(file => file.type.startsWith('image/'));
        
        if (imageFiles.length === 0) {
            alert('Por favor, selecione apenas arquivos de imagem!');
            return;
        }

        imageFiles.forEach(file => this.addPhoto(file));
        
        // Hide overlay after first photo
        if (this.photos.length === 0 && imageFiles.length > 0) {
            setTimeout(() => {
                this.dropZoneOverlay.classList.add('hidden');
            }, 500);
        }
    }

    addPhoto(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // Calcular tamanho baseado na proporção real da imagem
                const aspectRatio = img.width / img.height;
                const baseSize = 180; // tamanho base maior
                let finalWidth, finalHeight;
                
                if (aspectRatio >= 1) {
                    // Landscape ou quadrada
                    finalWidth = baseSize;
                    finalHeight = baseSize / aspectRatio;
                } else {
                    // Portrait
                    finalHeight = baseSize;
                    finalWidth = baseSize * aspectRatio;
                }
                
                // Garantir tamanhos mínimos e máximos
                const minSize = 120;
                const maxSize = 220;
                
                if (finalWidth < minSize) {
                    const scale = minSize / finalWidth;
                    finalWidth = minSize;
                    finalHeight = finalHeight * scale;
                }
                if (finalHeight < minSize) {
                    const scale = minSize / finalHeight;
                    finalHeight = minSize;
                    finalWidth = finalWidth * scale;
                }
                
                finalWidth = Math.min(finalWidth, maxSize);
                finalHeight = Math.min(finalHeight, maxSize);

                const photoData = {
                    id: Date.now() + Math.random(),
                    src: e.target.result,
                    img: img,
                    originalWidth: img.width,
                    originalHeight: img.height,
                    width: Math.round(finalWidth),
                    height: Math.round(finalHeight),
                    x: 0,
                    y: 0,
                    rotation: this.getRandomRotation(),
                    aspectRatio: aspectRatio,
                    zIndex: this.currentZIndex++
                };

                this.photos.push(photoData);
                this.createPhotoElement(photoData);
                this.positionPhotoRandomly(photoData);
                
                // Hide overlay after first photo
                if (this.photos.length === 1) {
                    this.dropZoneOverlay.classList.add('hidden');
                }
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    createPhotoElement(photoData) {
        const photoDiv = document.createElement('div');
        photoDiv.className = 'photo appearing';
        photoDiv.dataset.id = photoData.id;
        photoDiv.style.setProperty('--rotation', photoData.rotation + 'deg');

        const img = document.createElement('img');
        img.src = photoData.src;
        img.draggable = false;

        photoDiv.appendChild(img);
        this.collageContainer.appendChild(photoDiv);

        // Remove animation class after animation completes
        setTimeout(() => {
            photoDiv.classList.remove('appearing');
        }, 600);
    }

    positionPhotoRandomly(photoData) {
        const containerRect = this.collageContainer.getBoundingClientRect();
        const margin = 40;
        
        // For the first few photos, use a smart grid distribution (aumentei para 9)
        if (this.photos.length <= 9) {
            const position = this.getSmartGridPosition(photoData, containerRect, margin);
            if (position) {
                photoData.x = position.x;
                photoData.y = position.y;
                this.updatePhotoElement(photoData);
                return;
            }
        }
        
        // For subsequent photos or if grid fails, use overlap minimization
        let bestPosition = null;
        let minOverlap = Infinity;
        let attempts = 0;
        const maxAttempts = 30;

        while (attempts < maxAttempts) {
            // Generate candidate position with some randomness
            const candidateX = Math.random() * Math.max(0, containerRect.width - photoData.width - margin * 2) + margin;
            const candidateY = Math.random() * Math.max(0, containerRect.height - photoData.height - margin * 2) + margin;

            // Calculate overlap with existing photos
            let totalOverlap = 0;
            for (const existingPhoto of this.photos) {
                if (existingPhoto.id === photoData.id) continue;
                
                const overlap = this.calculateOverlap(
                    candidateX, candidateY, photoData.width, photoData.height,
                    existingPhoto.x, existingPhoto.y, existingPhoto.width, existingPhoto.height
                );
                totalOverlap += overlap;
            }

            // If this is the first photo or we found a position with less overlap
            if (this.photos.length <= 1 || totalOverlap < minOverlap) {
                minOverlap = totalOverlap;
                bestPosition = { x: candidateX, y: candidateY };
                
                // If we found a position with no overlap, use it
                if (totalOverlap === 0) break;
            }

            attempts++;
        }

        // Use the best position found
        if (bestPosition) {
            photoData.x = bestPosition.x;
            photoData.y = bestPosition.y;
        } else {
            // Fallback to simple random
            photoData.x = Math.random() * Math.max(0, containerRect.width - photoData.width - margin * 2) + margin;
            photoData.y = Math.random() * Math.max(0, containerRect.height - photoData.height - margin * 2) + margin;
        }

        this.updatePhotoElement(photoData);
    }

    getSmartGridPosition(photoData, containerRect, margin) {
        const photoIndex = this.photos.length - 1; // Current photo index
        const gridCols = 3;
        const gridRows = 3;
        
        // Usar apenas 60% da área central do container para concentrar as fotos
        const centralAreaRatio = 0.6;
        const centralWidth = containerRect.width * centralAreaRatio;
        const centralHeight = containerRect.height * centralAreaRatio;
        
        // Posição central da área reduzida
        const centerX = containerRect.width / 2;
        const centerY = containerRect.height / 2;
        const startX = centerX - centralWidth / 2;
        const startY = centerY - centralHeight / 2;
        
        // Calculate grid cell dimensions na área central
        const cellWidth = centralWidth / gridCols;
        const cellHeight = centralHeight / gridRows;
        
        // Get grid position for this photo
        const gridX = photoIndex % gridCols;
        const gridY = Math.floor(photoIndex / gridCols);
        
        if (gridY >= gridRows) return null; // Beyond grid, use random
        
        // Calculate base position in grid cell
        const baseCellX = startX + gridX * cellWidth;
        const baseCellY = startY + gridY * cellHeight;
        
        // Add some randomness within the cell to make it look natural (menor randomização)
        const randomOffsetX = (Math.random() - 0.5) * (cellWidth * 0.3);
        const randomOffsetY = (Math.random() - 0.5) * (cellHeight * 0.3);
        
        // Ensure photo stays within bounds
        const finalX = Math.max(margin, Math.min(
            baseCellX + randomOffsetX, 
            containerRect.width - photoData.width - margin
        ));
        const finalY = Math.max(margin, Math.min(
            baseCellY + randomOffsetY, 
            containerRect.height - photoData.height - margin
        ));
        
        return { x: finalX, y: finalY };
    }

    calculateOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
        // Calculate the overlap area between two rectangles
        const left = Math.max(x1, x2);
        const right = Math.min(x1 + w1, x2 + w2);
        const top = Math.max(y1, y2);
        const bottom = Math.min(y1 + h1, y2 + h2);

        if (left < right && top < bottom) {
            return (right - left) * (bottom - top);
        }
        return 0;
    }

    updatePhotoElement(photoData) {
        const photoElement = this.collageContainer.querySelector(`[data-id="${photoData.id}"]`);
        if (photoElement) {
            photoElement.style.left = photoData.x + 'px';
            photoElement.style.top = photoData.y + 'px';
            photoElement.style.width = photoData.width + 'px';
            photoElement.style.height = photoData.height + 'px';
            photoElement.style.transform = `rotate(${photoData.rotation}deg)`;
            photoElement.style.zIndex = photoData.zIndex;
        }
    }

    getRandomRotation() {
        return (Math.random() - 0.5) * 20; // Rotação entre -10 e +10 graus
    }

    handleMouseDown(e) {
        const photoElement = e.target.closest('.photo');
        if (!photoElement) return;

        e.preventDefault();
        const photoData = this.photos.find(p => p.id == photoElement.dataset.id);
        if (!photoData) return;

        const rect = photoElement.getBoundingClientRect();
        const containerRect = this.collageContainer.getBoundingClientRect();
        
        this.dragOffset.x = e.clientX - rect.left;
        this.dragOffset.y = e.clientY - rect.top;
        this.clickStartTime = Date.now();
        this.hasMoved = false;

        // Start long press timer for resizing
        this.longPressTimer = setTimeout(() => {
            this.startResize(photoData, photoElement);
        }, this.longPressDelay);

        // Prepare for potential drag
        this.draggedPhoto = photoData;
        photoElement.style.zIndex = '1001';
    }

    handleMouseMove(e) {
        if (this.resizingPhoto) {
            // Don't move while resizing
            return;
        }

        if (!this.draggedPhoto) return;

        // Mark that mouse has moved
        this.hasMoved = true;

        // Cancel long press if mouse moves (it's a drag, not a hold)
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }

        e.preventDefault();
        const containerRect = this.collageContainer.getBoundingClientRect();
        
        let newX = e.clientX - containerRect.left - this.dragOffset.x;
        let newY = e.clientY - containerRect.top - this.dragOffset.y;

        // Keep photo within bounds
        const margin = 20;
        newX = Math.max(margin, Math.min(newX, containerRect.width - this.draggedPhoto.width - margin));
        newY = Math.max(margin, Math.min(newY, containerRect.height - this.draggedPhoto.height - margin));

        this.draggedPhoto.x = newX;
        this.draggedPhoto.y = newY;
        
        // Add dragging class
        const photoElement = this.collageContainer.querySelector(`[data-id="${this.draggedPhoto.id}"]`);
        if (photoElement && !photoElement.classList.contains('dragging')) {
            photoElement.classList.add('dragging');
        }
        
        this.updatePhotoElement(this.draggedPhoto);
    }

    handleMouseUp(e) {
        // Clear long press timer
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }

        // Stop resizing
        if (this.resizingPhoto) {
            this.stopResize();
            return;
        }

        // Handle simple click vs drag
        if (this.draggedPhoto) {
            const clickDuration = Date.now() - this.clickStartTime;
            const photoElement = this.collageContainer.querySelector(`[data-id="${this.draggedPhoto.id}"]`);
            
            // If it was a simple click (short duration and no movement)
            if (clickDuration < this.longPressDelay && !this.hasMoved) {
                this.bringToFront(this.draggedPhoto);
            }
            
            if (photoElement) {
                photoElement.classList.remove('dragging');
                // Don't reset z-index here, let the photo keep its new position
            }
            this.draggedPhoto = null;
        }
    }

    bringToFront(photoData) {
        // Update z-index to bring to front
        photoData.zIndex = this.currentZIndex++;
        this.updatePhotoElement(photoData);
    }

    startResize(photoData, photoElement) {
        this.resizingPhoto = photoData;
        this.resizeDirection = 1; // Começar crescendo
        photoElement.classList.add('resizing');
        
        // Cancel drag operation
        if (this.draggedPhoto === photoData) {
            photoElement.classList.remove('dragging');
            this.draggedPhoto = null;
        }

        // Start resize animation
        this.resizeInterval = setInterval(() => {
            this.performResize();
        }, 16); // ~60 FPS
    }

    performResize() {
        if (!this.resizingPhoto) return;

        const photo = this.resizingPhoto;
        const minSize = 60;
        const maxSize = 400;

        // Calculate new size
        let newWidth = photo.width + (this.resizeSpeed * this.resizeDirection);
        let newHeight = photo.height + (this.resizeSpeed * this.resizeDirection);

        // Maintain aspect ratio
        if (photo.aspectRatio > 1) {
            // Landscape
            newHeight = newWidth / photo.aspectRatio;
        } else {
            // Portrait or square
            newWidth = newHeight * photo.aspectRatio;
        }

        // Check bounds and reverse direction if needed
        if (newWidth >= maxSize || newHeight >= maxSize) {
            this.resizeDirection = -1;
            newWidth = Math.min(newWidth, maxSize);
            newHeight = Math.min(newHeight, maxSize);
        } else if (newWidth <= minSize || newHeight <= minSize) {
            this.resizeDirection = 1;
            newWidth = Math.max(newWidth, minSize);
            newHeight = Math.max(newHeight, minSize);
        }

        // Update photo data
        photo.width = newWidth;
        photo.height = newHeight;

        // Update visual element
        this.updatePhotoElement(photo);
    }

    stopResize() {
        if (this.resizeInterval) {
            clearInterval(this.resizeInterval);
            this.resizeInterval = null;
        }

        if (this.resizingPhoto) {
            const photoElement = this.collageContainer.querySelector(`[data-id="${this.resizingPhoto.id}"]`);
            if (photoElement) {
                photoElement.classList.remove('resizing');
                photoElement.style.zIndex = '';
            }
            this.resizingPhoto = null;
        }
    }

    shufflePhotos() {
        this.photos.forEach((photo, index) => {
            photo.rotation = this.getRandomRotation();
            
            // Usar sistema concentrado para embaralhamento também
            const containerRect = this.collageContainer.getBoundingClientRect();
            const margin = 40;
            
            // Se temos poucas fotos, usar o grid concentrado
            if (this.photos.length <= 9) {
                const position = this.getShuffleGridPosition(index, containerRect, margin, photo);
                if (position) {
                    photo.x = position.x;
                    photo.y = position.y;
                    this.updatePhotoElement(photo);
                    return;
                }
            }
            
            // Para muitas fotos, usar área concentrada mas aleatória
            this.positionPhotoInCentralArea(photo, containerRect, margin);
        });
    }

    getShuffleGridPosition(index, containerRect, margin, photoData) {
        const gridCols = 3;
        const gridRows = 3;
        
        // Usar área central concentrada (mesmo sistema)
        const centralAreaRatio = 0.65;
        const centralWidth = containerRect.width * centralAreaRatio;
        const centralHeight = containerRect.height * centralAreaRatio;
        
        const centerX = containerRect.width / 2;
        const centerY = containerRect.height / 2;
        const startX = centerX - centralWidth / 2;
        const startY = centerY - centralHeight / 2;
        
        const cellWidth = centralWidth / gridCols;
        const cellHeight = centralHeight / gridRows;
        
        const gridX = index % gridCols;
        const gridY = Math.floor(index / gridCols);
        
        if (gridY >= gridRows) return null;
        
        const baseCellX = startX + gridX * cellWidth;
        const baseCellY = startY + gridY * cellHeight;
        
        // Mais randomização no embaralhamento
        const randomOffsetX = (Math.random() - 0.5) * (cellWidth * 0.6);
        const randomOffsetY = (Math.random() - 0.5) * (cellHeight * 0.6);
        
        const finalX = Math.max(margin, Math.min(
            baseCellX + randomOffsetX, 
            containerRect.width - photoData.width - margin
        ));
        const finalY = Math.max(margin, Math.min(
            baseCellY + randomOffsetY, 
            containerRect.height - photoData.height - margin
        ));
        
        return { x: finalX, y: finalY };
    }

    positionPhotoInCentralArea(photoData, containerRect, margin) {
        // Para fotos além do grid, usar área central mas aleatória
        const centralAreaRatio = 0.7;
        const centralWidth = containerRect.width * centralAreaRatio;
        const centralHeight = containerRect.height * centralAreaRatio;
        
        const centerX = containerRect.width / 2;
        const centerY = containerRect.height / 2;
        const startX = centerX - centralWidth / 2;
        const startY = centerY - centralHeight / 2;
        
        photoData.x = startX + Math.random() * (centralWidth - photoData.width);
        photoData.y = startY + Math.random() * (centralHeight - photoData.height);
        
        // Garantir que não saia dos limites
        photoData.x = Math.max(margin, Math.min(photoData.x, containerRect.width - photoData.width - margin));
        photoData.y = Math.max(margin, Math.min(photoData.y, containerRect.height - photoData.height - margin));
        
        this.updatePhotoElement(photoData);
    }

    clearCollage() {
        if (this.photos.length === 0) return;
        
        if (confirm('Tem certeza que deseja limpar toda a colagem?')) {
            this.photos = [];
            this.collageContainer.querySelectorAll('.photo').forEach(photo => {
                photo.style.animation = 'photoAppear 0.3s reverse';
                setTimeout(() => photo.remove(), 300);
            });
            
            // Show overlay again
            setTimeout(() => {
                this.dropZoneOverlay.classList.remove('hidden');
            }, 400);
        }
    }

    openDownloadModal() {
        if (this.photos.length === 0) {
            alert('Adicione algumas fotos antes de baixar a colagem!');
            return;
        }
        this.qualityModal.classList.remove('hidden');
    }

    closeDownloadModal() {
        this.qualityModal.classList.add('hidden');
    }

    async downloadCollage(scale = 1) {
        if (this.photos.length === 0) {
            return;
        }

        const containerRect = this.collageContainer.getBoundingClientRect();
        this.canvas.width = containerRect.width * scale;
        this.canvas.height = containerRect.height * scale;

        // Clear canvas with transparent background
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Sort photos by z-index to maintain layering
        const sortedPhotos = [...this.photos].sort((a, b) => a.zIndex - b.zIndex);

        // Draw each photo
        for (const photo of sortedPhotos) {
            await this.drawPhotoOnCanvas(photo, scale);
        }

        // Download the canvas as image
        const link = document.createElement('a');
        link.download = `colagem_${new Date().getTime()}.png`;
        link.href = this.canvas.toDataURL('image/png', 1.0); // Highest quality PNG encoding
        link.click();
    }

    drawPhotoOnCanvas(photoData, scale) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                this.ctx.save();

                const x = (photoData.x + photoData.width / 2) * scale;
                const y = (photoData.y + photoData.height / 2) * scale;
                const width = photoData.width * scale;
                const height = photoData.height * scale;
                
                // Usa as mesmas configurações do CSS e aplica a escala
                const settings = this.polaroidSettings;
                const borderSize = settings.borderSize * scale;
                const borderSizeDouble = borderSize * 2;

                // Apply rotation
                this.ctx.translate(x, y);
                this.ctx.rotate((photoData.rotation * Math.PI) / 180);

                // Draw shadow first - usando valores escalados
                this.ctx.save();
                this.ctx.shadowColor = settings.shadowColor;
                this.ctx.shadowBlur = settings.shadowBlur * scale;
                this.ctx.shadowOffsetX = settings.shadowOffsetX * scale;
                this.ctx.shadowOffsetY = settings.shadowOffsetY * scale;
                this.ctx.fillStyle = settings.borderColor;
                this.ctx.fillRect(
                    -width / 2,
                    -height / 2,
                    width,
                    height
                );
                this.ctx.restore();

                // Draw white border (polaroid effect)
                this.ctx.fillStyle = settings.borderColor;
                this.ctx.fillRect(
                    -width / 2,
                    -height / 2,
                    width,
                    height
                );

                // Draw the image inside the border
                this.ctx.drawImage(
                    img,
                    -width / 2 + borderSize,
                    -height / 2 + borderSize,
                    width - borderSizeDouble,
                    height - borderSizeDouble
                );

                this.ctx.restore();
                resolve();
            };
            img.src = photoData.src;
        });
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new CollageCreator();
});