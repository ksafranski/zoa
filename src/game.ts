import { Blob } from './blob';
import { SmallBlob } from './smallBlob';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private blob: Blob;
  private smallBlobs: SmallBlob[] = [];
  private animationFrameId: number | null = null;
  private score: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not get 2D context');
    }
    this.ctx = ctx;

    // Set canvas size to match window
    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Initialize blob at center
    this.blob = new Blob(
      this.canvas.width / 2,
      this.canvas.height / 2,
      this.canvas.width,
      this.canvas.height
    );

    // Initialize small blobs (10-25 random number)
    const numSmallBlobs = 10 + Math.floor(Math.random() * 16); // 10 to 25
    const mainBlobRadius = this.blob.getRadius();
    
    for (let i = 0; i < numSmallBlobs; i++) {
      // Random position, ensuring they don't spawn too close to edges or main blob
      const margin = mainBlobRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      // Check if too close to main blob center
      const dx = x - this.canvas.width / 2;
      const dy = y - this.canvas.height / 2;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, try again with a different random position
      if (distance < mainBlobRadius * 2.5) {
        // Retry with a position further from center
        const angle = Math.random() * Math.PI * 2;
        const minDistance = mainBlobRadius * 2.5;
        const maxDistance = Math.min(this.canvas.width, this.canvas.height) / 2 - margin;
        const dist = minDistance + Math.random() * (maxDistance - minDistance);
        const newX = this.canvas.width / 2 + Math.cos(angle) * dist;
        const newY = this.canvas.height / 2 + Math.sin(angle) * dist;
        
        // Ensure within bounds
        const finalX = Math.max(margin, Math.min(this.canvas.width - margin, newX));
        const finalY = Math.max(margin, Math.min(this.canvas.height - margin, newY));
        
        this.smallBlobs.push(new SmallBlob(finalX, finalY, this.canvas.width, this.canvas.height, mainBlobRadius));
      } else {
        this.smallBlobs.push(new SmallBlob(x, y, this.canvas.width, this.canvas.height, mainBlobRadius));
      }
    }

    // Handle clicks
    this.canvas.addEventListener('click', (e) => this.handleClick(e));
  }

  private resize(): void {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    if (this.blob) {
      this.blob.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all small blobs
    for (const smallBlob of this.smallBlobs) {
      smallBlob.setBounds(this.canvas.width, this.canvas.height);
    }
  }

  private handleClick(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.blob.setTarget(x, y);
  }

  private update(deltaTime: number): void {
    this.blob.update(deltaTime);
    
    // Apply hair pull forces to creatures
    this.blob.applyHairPullForces(this.smallBlobs);
    
    const mainBlobRef = {
      getX: () => this.blob.getX(),
      getY: () => this.blob.getY(),
      getRadius: () => this.blob.getRadius()
    };
    
    // Update all small blobs with avoidance information
    for (const smallBlob of this.smallBlobs) {
      smallBlob.update(deltaTime, this.smallBlobs, mainBlobRef);
      
      // Check for collisions with main blob (when creature touches blob edge)
      if (!smallBlob.shouldRemove() && smallBlob.isCollidingWith(mainBlobRef)) {
        // Calculate score based on creature size on a scale of 1-10
        // Creatures range from 3px (smallest) to 9px (largest) radius
        // Map radius 3-9 to score 1-10: score = 1.5 * radius - 3.5
        const radius = smallBlob.getRadius();
        const points = Math.round(1.5 * radius - 3.5);
        const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
        this.score += clampedPoints;
        
        // Start fade-out immediately when touching blob edge
        smallBlob.startFadeOut();
      }
    }
    
    // Remove faded-out creatures
    this.smallBlobs = this.smallBlobs.filter(blob => !blob.shouldRemove());
  }

  private render(): void {
    // Clear canvas with gradient
    const gradient = this.ctx.createLinearGradient(
      this.canvas.width, 0,  // Start at upper right
      0, this.canvas.height  // End at lower left
    );
    // Background gradient with bright light blue tones
    gradient.addColorStop(0, '#B0E5F5');  // Bright sky blue at upper right
    gradient.addColorStop(1, '#D0F0FA');  // Very light blue at lower left
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw small blobs first (so main blob appears on top)
    for (const smallBlob of this.smallBlobs) {
      smallBlob.render(this.ctx);
    }
    
    // Draw blob with creature interaction for hairs
    this.blob.renderWithCreatures(this.ctx, this.smallBlobs);
    
    // Draw score in upper-right corner
    this.ctx.save();
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = '300 18px Arial'; // Weight 300, 3/4 of 24px = 18px
    this.ctx.textAlign = 'right';
    this.ctx.textBaseline = 'top';
    this.ctx.fillText(`Score: ${this.score}`, this.canvas.width - 20, 20);
    this.ctx.restore();
  }

  private gameLoop = (timestamp: number): void => {
    const deltaTime = timestamp - (this.lastFrameTime || timestamp);
    this.lastFrameTime = timestamp;

    this.update(deltaTime);
    this.render();

    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  private lastFrameTime: number = 0;

  public start(): void {
    this.lastFrameTime = performance.now();
    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }
}

