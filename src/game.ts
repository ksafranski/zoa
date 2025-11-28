import { Blob } from './blob';
import { SmallBlob } from './smallBlob';
import { InchWorm } from './inchWorm';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private blob: Blob;
  private smallBlobs: SmallBlob[] = [];
  private inchWorms: InchWorm[] = [];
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
    
    // Helper function to spawn a creature at a valid position
    const spawnCreature = (spawnX: number, spawnY: number, margin: number): { x: number; y: number } => {
      // Check if too close to main blob center
      const dx = spawnX - this.canvas.width / 2;
      const dy = spawnY - this.canvas.height / 2;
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
        return { x: finalX, y: finalY };
      } else {
        return { x: spawnX, y: spawnY };
      }
    };
    
    for (let i = 0; i < numSmallBlobs; i++) {
      // Random position, ensuring they don't spawn too close to edges or main blob
      const margin = mainBlobRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnCreature(x, y, margin);
      this.smallBlobs.push(new SmallBlob(pos.x, pos.y, this.canvas.width, this.canvas.height, mainBlobRadius));
    }
    
    // Initialize inch worms (5-15 random number)
    const numInchWorms = 5 + Math.floor(Math.random() * 11); // 5 to 15
    for (let i = 0; i < numInchWorms; i++) {
      // Random position, ensuring they don't spawn too close to edges or main blob
      const margin = mainBlobRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnCreature(x, y, margin);
      this.inchWorms.push(new InchWorm(pos.x, pos.y, this.canvas.width, this.canvas.height, mainBlobRadius));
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
    // Update bounds for all inch worms
    for (const inchWorm of this.inchWorms) {
      inchWorm.setBounds(this.canvas.width, this.canvas.height);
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
    
    // Combine all creatures for hair pull forces (pass actual instances, not wrappers)
    const allCreatures: any[] = [...this.smallBlobs, ...this.inchWorms];
    
    // Apply hair pull forces to all creatures
    this.blob.applyHairPullForces(allCreatures);
    
    const mainBlobRef = {
      getX: () => this.blob.getX(),
      getY: () => this.blob.getY(),
      getRadius: () => this.blob.getRadius()
    };
    
    // Combine all creatures for avoidance (as wrapper objects for inch worms)
    const allCreaturesForAvoidance = [
      ...this.smallBlobs.map(b => ({
        getX: () => b.getX(),
        getY: () => b.getY(),
        getRadius: () => b.getRadius(),
        shouldRemove: () => b.shouldRemove()
      })),
      ...this.inchWorms.map(w => ({
        getX: () => w.getX(),
        getY: () => w.getY(),
        getRadius: () => w.getRadius(),
        shouldRemove: () => w.shouldRemove()
      }))
    ];
    
    // Update all small blobs with avoidance information (pass actual SmallBlob array)
    for (const smallBlob of this.smallBlobs) {
      smallBlob.update(deltaTime, this.smallBlobs, mainBlobRef);
      
      // Check if creature is grabbed by 2+ hairs and is under the blob (completely consumed)
      if (!smallBlob.shouldRemove() && this.blob.isCreatureGrabbed(smallBlob) && smallBlob.isUnderBlob(mainBlobRef)) {
        // Only score once per creature
        if (!smallBlob['hasBeenScored']) {
          // Calculate score based on creature size on a scale of 1-10
          // Creatures range from 3px (smallest) to 9px (largest) radius
          // Map radius 3-9 to score 1-10: score = 1.5 * radius - 3.5
          const radius = smallBlob.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          smallBlob['hasBeenScored'] = true;
          
          // Grow the blob slightly when consuming a creature
          this.blob.grow(1.2);
        }
        
        // Disappear instantly when completely under blob
        smallBlob.startFadeOut();
      }
    }
    
    // Update all inch worms with avoidance information (pass wrapper array)
    for (const inchWorm of this.inchWorms) {
      inchWorm.update(deltaTime, allCreaturesForAvoidance, mainBlobRef);
      
      // Check if creature is grabbed by 2+ hairs and is under the blob (completely consumed)
      if (!inchWorm.shouldRemove() && this.blob.isCreatureGrabbed(inchWorm) && inchWorm.isUnderBlob(mainBlobRef)) {
        // Only score once per creature
        if (!inchWorm['hasBeenScored']) {
          // Calculate score based on creature size on a scale of 1-10
          // Use same scoring system as small blobs
          const radius = inchWorm.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          inchWorm['hasBeenScored'] = true;
          
          // Grow the blob slightly when consuming a creature
          this.blob.grow(1.2);
        }
        
        // Disappear instantly when completely under blob
        inchWorm.startFadeOut();
      }
    }
    
    // Remove faded-out creatures
    this.smallBlobs = this.smallBlobs.filter(blob => !blob.shouldRemove());
    this.inchWorms = this.inchWorms.filter(worm => !worm.shouldRemove());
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

    // Separate creatures into grabbed and not grabbed
    const grabbedSmallBlobs: SmallBlob[] = [];
    const notGrabbedSmallBlobs: SmallBlob[] = [];
    for (const smallBlob of this.smallBlobs) {
      if (this.blob.isCreatureGrabbed(smallBlob)) {
        grabbedSmallBlobs.push(smallBlob);
      } else {
        notGrabbedSmallBlobs.push(smallBlob);
      }
    }
    
    const grabbedInchWorms: InchWorm[] = [];
    const notGrabbedInchWorms: InchWorm[] = [];
    for (const inchWorm of this.inchWorms) {
      if (this.blob.isCreatureGrabbed(inchWorm)) {
        grabbedInchWorms.push(inchWorm);
      } else {
        notGrabbedInchWorms.push(inchWorm);
      }
    }
    
    // Draw grabbed creatures first (below the blob)
    for (const smallBlob of grabbedSmallBlobs) {
      smallBlob.render(this.ctx);
    }
    for (const inchWorm of grabbedInchWorms) {
      inchWorm.render(this.ctx);
    }
    
    // Combine all creatures for blob rendering (pass actual instances)
    const allCreaturesForRender = [...this.smallBlobs, ...this.inchWorms];
    
    // Draw blob with creature interaction for hairs
    this.blob.renderWithCreatures(this.ctx, allCreaturesForRender);
    
    // Draw non-grabbed creatures on top
    for (const smallBlob of notGrabbedSmallBlobs) {
      smallBlob.render(this.ctx);
    }
    for (const inchWorm of notGrabbedInchWorms) {
      inchWorm.render(this.ctx);
    }
    
    // Draw vignette effect (radial gradient with darker edges)
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const maxRadius = Math.sqrt(centerX * centerX + centerY * centerY);
    const vignetteGradient = this.ctx.createRadialGradient(
      centerX, centerY, 0,  // Start at center, radius 0
      centerX, centerY, maxRadius  // End at edges
    );
    // Transparent in center, transition to dark at 60%, even darker at edges
    vignetteGradient.addColorStop(0, 'rgba(0, 0, 0, 0)');  // Fully transparent at center
    vignetteGradient.addColorStop(0.6, 'rgba(0, 0, 0, 0.15)');  // Dark color at 60%
    vignetteGradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');  // Even darker at edges (35% opacity)
    this.ctx.fillStyle = vignetteGradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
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

