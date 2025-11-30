import { Zoa } from './zoa';
import { Germ } from './germ';
import { Worm } from './worm';
import { Stenta } from './stenta';
import { Particle } from './particle';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private zoa: Zoa;
  private germs: Germ[] = [];
  private worms: Worm[] = [];
  private stentas: Stenta[] = [];
  private particles: Particle[] = [];
  private animationFrameId: number | null = null;
  private score: number = 0;
  private audioContext: AudioContext | null = null;
  private ambientBuffer: AudioBuffer | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private audioReady: boolean = false;
  private audioAttempted: boolean = false;
  
  // Depth progression system
  private depthLevel: number = 0; // Current depth level (0 = surface)
  private initialCreatureCount: number = 0; // Total creatures at start of depth
  private consumedCreatureCount: number = 0; // Creatures consumed at this depth
  private isTransitioning: boolean = false; // Whether currently in transition
  private transitionTimer: number = 0; // Timer for transition animation
  private transitionDuration: number = 1000; // 1 second for transition
  private transitionCreatures: Array<{ 
    type: 'germ' | 'worm' | 'stenta'; 
    fadeProgress: number; // 0 to 1 for fade in animation (0 = invisible, 1 = full opacity)
    creature: Germ | Worm | Stenta;
  }> = [];
  private initialZoaRadius: number; // Store initial Zoa radius for consistent creature sizing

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

    // Initialize zoa at center
    this.zoa = new Zoa(
      this.canvas.width / 2,
      this.canvas.height / 2,
      this.canvas.width,
      this.canvas.height
    );

    // Store initial Zoa radius for consistent creature sizing across all depth levels
    this.initialZoaRadius = this.zoa.getRadius();

    // Initialize bacteria (10-25 random number)
    const numGerms = 10 + Math.floor(Math.random() * 16); // 10 to 25
    const mainZoaRadius = this.initialZoaRadius;
    
    // Helper function to spawn a bacterium at a valid position
    const spawnBacterium = (spawnX: number, spawnY: number, margin: number): { x: number; y: number } => {
      // Check if too close to main zoa center
      const dx = spawnX - this.canvas.width / 2;
      const dy = spawnY - this.canvas.height / 2;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, try again with a different random position
      if (distance < mainZoaRadius * 2.5) {
        // Retry with a position further from center
        const angle = Math.random() * Math.PI * 2;
        const minDistance = mainZoaRadius * 2.5;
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
    
    for (let i = 0; i < numGerms; i++) {
      // Random position, ensuring they don't spawn too close to edges or main zoa
      const margin = mainZoaRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnBacterium(x, y, margin);
      this.germs.push(new Germ(pos.x, pos.y, this.canvas.width, this.canvas.height, mainZoaRadius));
    }
    
    // Initialize worms (5-15 random number)
    const numWorms = 5 + Math.floor(Math.random() * 11); // 5 to 15
    for (let i = 0; i < numWorms; i++) {
      // Random position, ensuring they don't spawn too close to edges or main zoa
      const margin = mainZoaRadius * 2;
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnBacterium(x, y, margin);
      this.worms.push(new Worm(pos.x, pos.y, this.canvas.width, this.canvas.height, mainZoaRadius));
    }
    
    // Initialize stentas (2-4 random number, they're larger and rarer)
    const numStentas = 2 + Math.floor(Math.random() * 3); // 2 to 4
    for (let i = 0; i < numStentas; i++) {
      // Random position, ensuring they don't spawn too close to edges or main zoa
      const margin = mainZoaRadius * 3; // Larger margin for larger creatures
      const x = margin + Math.random() * (this.canvas.width - margin * 2);
      const y = margin + Math.random() * (this.canvas.height - margin * 2);
      
      const pos = spawnBacterium(x, y, margin);
      this.stentas.push(new Stenta(pos.x, pos.y, this.canvas.width, this.canvas.height, mainZoaRadius));
    }
    
    // Initialize particles (100-200 floating dust particles for more atmosphere)
    const numParticles = 100 + Math.floor(Math.random() * 101); // 100 to 200
    for (let i = 0; i < numParticles; i++) {
      const x = Math.random() * this.canvas.width;
      const y = Math.random() * this.canvas.height;
      this.particles.push(new Particle(x, y, this.canvas.width, this.canvas.height));
    }

    // Initialize depth tracking
    this.initialCreatureCount = this.germs.length + this.worms.length + this.stentas.length;
    this.consumedCreatureCount = 0;

    // Initialize Web Audio API for gapless looping
    this.initAudio();

    // Handle clicks
    this.canvas.addEventListener('click', (e) => this.handleClick(e));
    
    // Handle keyboard shortcuts (for testing)
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
  }

  private resize(): void {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    if (this.zoa) {
      this.zoa.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all bacteria
    for (const germ of this.germs) {
      germ.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all worms
    for (const worm of this.worms) {
      worm.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all stentas
    for (const stenta of this.stentas) {
      stenta.setBounds(this.canvas.width, this.canvas.height);
    }
    // Update bounds for all particles
    for (const particle of this.particles) {
      particle.setBounds(this.canvas.width, this.canvas.height);
    }
  }

  private handleClick(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.zoa.setTarget(x, y);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Spacebar: manually trigger depth transition (for testing)
    if (e.code === 'Space' && !this.isTransitioning) {
      e.preventDefault();
      this.startDepthTransition();
      console.log(`Manual depth transition triggered. Now at depth ${this.depthLevel}`);
    }
  }

  /**
   * Initialize Web Audio API for gapless ambient music looping
   */
  private async initAudio(): Promise<void> {
    try {
      // Create audio context (will be resumed on user interaction if needed)
      this.audioContext = new AudioContext();
      
      // Create gain node for volume control
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = 0.15; // 15% volume for soft background music
      this.gainNode.connect(this.audioContext.destination);
      
      // Load the audio file
      const response = await fetch('/ambient_loop.mp3');
      const arrayBuffer = await response.arrayBuffer();
      this.ambientBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      
      this.audioReady = true;
      console.log('Ambient audio loaded successfully');
      
      // Try to start audio if game has already started
      if (this.animationFrameId !== null && !this.audioAttempted) {
        this.startAmbientAudio();
      }
    } catch (error) {
      console.error('Failed to load ambient audio:', error);
    }
  }

  /**
   * Start playing the ambient audio with gapless looping
   */
  private startAmbientAudio(): void {
    if (!this.audioReady || !this.audioContext || !this.ambientBuffer || !this.gainNode) {
      console.log('Audio not ready yet');
      return;
    }

    if (this.audioAttempted) {
      console.log('Audio already attempted');
      return;
    }

    this.audioAttempted = true;

    // Function to actually start the audio
    const playAudio = async () => {
      try {
        // Resume audio context if it's suspended (browser autoplay policy)
        if (this.audioContext!.state === 'suspended') {
          await this.audioContext!.resume();
          console.log('Audio context resumed');
        }

        // Create a new buffer source for playback
        this.ambientSource = this.audioContext!.createBufferSource();
        this.ambientSource.buffer = this.ambientBuffer;
        this.ambientSource.loop = true; // Enable gapless looping
        this.ambientSource.connect(this.gainNode!);
        this.ambientSource.start(0);
        
        console.log('Ambient music started successfully');
      } catch (error) {
        console.error('Failed to start audio:', error);
      }
    };

    // Try to play immediately
    playAudio();

    // If autoplay is blocked, set up click handler to start on interaction
    if (this.audioContext.state === 'suspended') {
      console.log('Audio context suspended - will start on user interaction');
      const resumeOnInteraction = () => {
        playAudio();
        document.removeEventListener('click', resumeOnInteraction);
      };
      document.addEventListener('click', resumeOnInteraction, { once: true });
    }
  }

  /**
   * Stop the ambient audio
   */
  private stopAmbientAudio(): void {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch (error) {
        // Source may already be stopped
      }
      this.ambientSource = null;
    }
    this.audioAttempted = false;
  }

  /**
   * Check if enough creatures have been consumed to trigger depth transition
   */
  private checkDepthTransition(): void {
    if (this.isTransitioning) return;
    
    const currentTotalCreatures = this.germs.length + this.worms.length + this.stentas.length;
    const actualConsumed = this.initialCreatureCount - currentTotalCreatures;
    
    // Trigger transition when 50% of initial creatures consumed
    if (actualConsumed >= this.initialCreatureCount * 0.5) {
      this.startDepthTransition();
    }
  }

  /**
   * Start the depth transition animation
   */
  private startDepthTransition(): void {
    this.isTransitioning = true;
    this.transitionTimer = 0;
    this.depthLevel++;
    
    // Create transition creatures that will fade in during transition
    this.transitionCreatures = [];
    
    // Base creature count matches initial level (17-44 creatures, ~30 average)
    // Germs: 10-25, Worms: 5-15, Stentas: 2-4
    const baseNumGerms = 10 + Math.floor(Math.random() * 16);
    const baseNumWorms = 5 + Math.floor(Math.random() * 11);
    const baseNumStentas = 2 + Math.floor(Math.random() * 3);
    const baseNumCreatures = baseNumGerms + baseNumWorms + baseNumStentas;
    
    // Adjust based on depth (85% of previous level each time)
    const spawnMultiplier = this.getDepthSpawnMultiplier();
    const numTransitionCreatures = Math.max(1, Math.floor(baseNumCreatures * spawnMultiplier)); // At least 1 creature
    
    // Use initial Zoa radius for consistent creature sizing, not current (growing) radius
    const creatureSizeRadius = this.initialZoaRadius;
    // Use current Zoa radius for positioning to avoid spawning on top of the now-larger Zoa
    const currentZoaRadius = this.zoa.getRadius();
    const mainZoaX = this.zoa.getX();
    const mainZoaY = this.zoa.getY();
    
    // Helper function to spawn at a safe position away from Zoa
    const spawnSafePosition = (margin: number): { x: number; y: number } => {
      let attempts = 0;
      const maxAttempts = 50;
      
      while (attempts < maxAttempts) {
        const x = margin + Math.random() * (this.canvas.width - margin * 2);
        const y = margin + Math.random() * (this.canvas.height - margin * 2);
        
        // Check if too close to main zoa center
        const dx = x - mainZoaX;
        const dy = y - mainZoaY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Must be at least 2.5x the current zoa radius away (use current radius for positioning)
        if (distance >= currentZoaRadius * 2.5) {
          return { x, y };
        }
        
        attempts++;
      }
      
      // Fallback: spawn far from center
      const angle = Math.random() * Math.PI * 2;
      const minDistance = currentZoaRadius * 2.5;
      const maxDistance = Math.min(this.canvas.width, this.canvas.height) / 2 - margin;
      const dist = minDistance + Math.random() * (maxDistance - minDistance);
      return {
        x: mainZoaX + Math.cos(angle) * dist,
        y: mainZoaY + Math.sin(angle) * dist
      };
    };
    
    for (let i = 0; i < numTransitionCreatures; i++) {
      const type = Math.random() < 0.4 ? 'germ' : (Math.random() < 0.7 ? 'worm' : 'stenta');
      
      // Use appropriate margin based on creature type (use current Zoa radius for positioning)
      const margin = type === 'stenta' ? currentZoaRadius * 3 : currentZoaRadius * 2;
      const pos = spawnSafePosition(margin);
      
      let creature: Germ | Worm | Stenta;
      
      // Use initial Zoa radius for creature sizing (consistent size across all depths)
      if (type === 'germ') {
        creature = new Germ(pos.x, pos.y, this.canvas.width, this.canvas.height, creatureSizeRadius);
      } else if (type === 'worm') {
        creature = new Worm(pos.x, pos.y, this.canvas.width, this.canvas.height, creatureSizeRadius);
      } else {
        creature = new Stenta(pos.x, pos.y, this.canvas.width, this.canvas.height, creatureSizeRadius);
      }
      
      this.transitionCreatures.push({
        type,
        fadeProgress: 0, // Start fully transparent
        creature
      });
    }
  }

  /**
   * Update transition animation
   */
  private updateTransition(deltaTime: number): void {
    if (!this.isTransitioning) return;
    
    this.transitionTimer += deltaTime;
    const transitionProgress = Math.min(1, this.transitionTimer / this.transitionDuration);
    
    // Update transition creatures fade-in progress (simple linear fade from 0 to 1)
    for (const tc of this.transitionCreatures) {
      tc.fadeProgress = transitionProgress;
      // Update creatures so they continue moving during transition
      tc.creature.update(deltaTime, [], null);
    }
    
    // End transition
    if (transitionProgress >= 1) {
      this.endDepthTransition();
    }
  }

  /**
   * Get the current transition progress (0 to 1), or 0 if not transitioning
   */
  private getTransitionProgress(): number {
    if (!this.isTransitioning) return 0;
    return Math.min(1, this.transitionTimer / this.transitionDuration);
  }

  /**
   * End the depth transition and add creatures to game
   */
  private endDepthTransition(): void {
    this.isTransitioning = false;
    this.transitionTimer = 0;
    
    // Remove all old creatures (they've faded out completely)
    this.germs = [];
    this.worms = [];
    this.stentas = [];
    
    // Add ALL transition creatures to game (spawn rate was already applied when creating them)
    for (const tc of this.transitionCreatures) {
      if (tc.type === 'germ') {
        this.germs.push(tc.creature as Germ);
      } else if (tc.type === 'worm') {
        this.worms.push(tc.creature as Worm);
      } else {
        this.stentas.push(tc.creature as Stenta);
      }
    }
    
    this.transitionCreatures = [];
    
    // Reset tracking for new depth
    this.initialCreatureCount = this.germs.length + this.worms.length + this.stentas.length;
    this.consumedCreatureCount = 0;
  }

  /**
   * Get spawn multiplier based on depth (reduces creature count as you go deeper)
   * Each level has about 85% of the previous level's population (15% reduction per level)
   */
  private getDepthSpawnMultiplier(): number {
    // Surface (depth 0): 100%
    // Depth 1: 85%
    // Depth 2: 72%
    // Depth 3: 61%
    // Depth 4: 52%
    // Depth 5: 44%
    // Depth 6: 37%
    // etc. (exponential decay)
    return Math.pow(0.85, this.depthLevel);
  }

  /**
   * Get creature opacity multiplier based on depth
   * Returns separate values for old creatures (fade out) and new creatures (constant)
   */
  private getDepthOpacityMultiplier(): { oldCreatures: number; newCreatures: number } {
    // Base opacity for this depth (60% minimum)
    const baseOpacity = Math.max(0.6, 1 - (this.depthLevel * 0.08));
    
    if (this.isTransitioning) {
      const transitionProgress = this.getTransitionProgress();
      // Old creatures fade out from baseOpacity to 0
      const oldCreatureOpacity = baseOpacity * (1 - transitionProgress);
      // New creatures stay at constant baseOpacity (their fade-in is handled separately)
      return { oldCreatures: oldCreatureOpacity, newCreatures: baseOpacity };
    }
    
    // Not transitioning - both use same opacity
    return { oldCreatures: baseOpacity, newCreatures: baseOpacity };
  }

  /**
   * Get background darkness based on depth (interpolates during transition)
   */
  private getDepthDarkness(): { light: string; dark: string } {
    // Base colors
    const baseLightR = 0x2d;
    const baseLightG = 0x32;
    const baseLightB = 0x38;
    
    const baseDarkR = 0x20;
    const baseDarkG = 0x23;
    const baseDarkB = 0x27;
    
    // Calculate effective depth with smooth transition
    let effectiveDepth = this.depthLevel;
    if (this.isTransitioning) {
      // During transition, interpolate from previous depth to current depth
      const transitionProgress = this.getTransitionProgress();
      effectiveDepth = (this.depthLevel - 1) + transitionProgress;
    }
    
    // Darken by 8 units per depth level (gradual darkening)
    const darkenAmount = effectiveDepth * 8;
    
    const lightR = Math.max(0, baseLightR - darkenAmount);
    const lightG = Math.max(0, baseLightG - darkenAmount);
    const lightB = Math.max(0, baseLightB - darkenAmount);
    
    const darkR = Math.max(0, baseDarkR - darkenAmount);
    const darkG = Math.max(0, baseDarkG - darkenAmount);
    const darkB = Math.max(0, baseDarkB - darkenAmount);
    
    return {
      light: `rgb(${lightR}, ${lightG}, ${lightB})`,
      dark: `rgb(${darkR}, ${darkG}, ${darkB})`
    };
  }

  private update(deltaTime: number): void {
    // Update transition if active (but don't skip normal updates)
    if (this.isTransitioning) {
      this.updateTransition(deltaTime);
    }
    
    // Update particles
    for (const particle of this.particles) {
      particle.update(deltaTime);
    }
    
    this.zoa.update(deltaTime);
    
    // Combine all bacteria for hair pull forces (pass actual instances, not wrappers)
    const allBacteria: any[] = [...this.germs, ...this.worms, ...this.stentas];
    
    // Apply hair pull forces to all bacteria
    this.zoa.applyHairPullForces(allBacteria);
    
    const mainZoaRef = {
      getX: () => this.zoa.getX(),
      getY: () => this.zoa.getY(),
      getRadius: () => this.zoa.getRadius()
    };
    
    // Combine all bacteria for avoidance (as wrapper objects for worms and germs)
    // Include stentas with special body-checking method
    const allBacteriaForAvoidance = [
      ...this.germs.map(b => ({
        getX: () => b.getX(),
        getY: () => b.getY(),
        getRadius: () => b.getRadius(),
        shouldRemove: () => b.shouldRemove(),
        isPointNearBody: null as ((x: number, y: number, margin: number) => boolean) | null
      })),
      ...this.worms.map(w => ({
        getX: () => w.getX(),
        getY: () => w.getY(),
        getRadius: () => w.getRadius(),
        shouldRemove: () => w.shouldRemove(),
        isPointNearBody: null as ((x: number, y: number, margin: number) => boolean) | null
      })),
      ...this.stentas.map(s => ({
        getX: () => s.getX(),
        getY: () => s.getY(),
        getRadius: () => s.getRadius(),
        shouldRemove: () => s.shouldRemove(),
        isPointNearBody: (x: number, y: number, margin: number) => s.isPointNearBody(x, y, margin),
        getAvoidanceMarginForPoint: (x: number, y: number) => s.getAvoidanceMarginForPoint(x, y)
      }))
    ];
    
    // Update all germs with avoidance information (pass all creatures including stentas)
    for (const germ of this.germs) {
      germ.update(deltaTime, allBacteriaForAvoidance, mainZoaRef);
      
      // Check if bacterium is grabbed by 2+ hairs and is under the zoa (completely consumed)
      if (!germ.shouldRemove() && this.zoa.isBacteriumGrabbed(germ) && germ.isUnderBlob(mainZoaRef)) {
        // Only score once per bacterium
        if (!germ.hasBeenScored) {
          // Calculate score based on bacterium size on a scale of 1-10
          // Bacteria range from 3px (smallest) to 9px (largest) radius
          // Map radius 3-9 to score 1-10: score = 1.5 * radius - 3.5
          const radius = germ.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          germ.hasBeenScored = true;
          
          // Grow the zoa slightly when consuming a bacterium
          this.zoa.grow(1.2 * 0.5);
        }
        
        // Disappear instantly when completely under zoa
        germ.startFadeOut();
      }
    }
    
    // Update all worms with avoidance information (pass wrapper array)
    for (const worm of this.worms) {
      worm.update(deltaTime, allBacteriaForAvoidance, mainZoaRef);
      
      // Check if bacterium is grabbed by 2+ hairs and is under the zoa (completely consumed)
      if (!worm.shouldRemove() && this.zoa.isBacteriumGrabbed(worm) && worm.isUnderBlob(mainZoaRef)) {
        // Only score once per bacterium
        if (!worm.hasBeenScored) {
          // Calculate score based on bacterium size on a scale of 1-10
          // Use same scoring system as germs
          const radius = worm.getRadius();
          const points = Math.round(1.5 * radius - 3.5);
          const clampedPoints = Math.max(1, Math.min(10, points)); // Clamp to 1-10
          this.score += clampedPoints;
          worm.hasBeenScored = true;
          
          // Grow the zoa slightly when consuming a bacterium
          this.zoa.grow(1.2 * 0.5);
        }
        
        // Disappear instantly when completely under zoa
        worm.startFadeOut();
      }
    }
    
    // Stentas need access to all creatures (worms, germs, and other stentas)
    // Pass actual instances so stentas can call shrink() method on prey
    const allCreaturesForStenta: any[] = [
      ...this.worms,  // Pass actual worm instances
      ...this.germs,  // Pass actual germ instances
      ...this.stentas // Pass actual stenta instances for avoidance
    ];
    
    // Update all stentas with all creatures (they'll filter prey vs other stentas internally)
    for (const stenta of this.stentas) {
      stenta.update(deltaTime, allCreaturesForStenta, mainZoaRef);
      
      // Check if stenta is being attacked (connected to nucleus via hairs)
      // When attacked, it shrinks. When shrunk to 30%, it can be pulled in like worms/germs
      if (!stenta.shouldRemove() && stenta.isAttacked()) {
        // Get mass removed this frame and grow zoa by 25% of it
        const massRemoved = (stenta as any).getMassRemovedThisFrame();
        if (massRemoved > 0) {
          // Mass is radius^2, so to add 25% of mass removed to zoa:
          // newZoaMass = oldZoaMass + 0.25 * massRemoved
          // newZoaRadius^2 = oldZoaRadius^2 + 0.25 * massRemoved
          // newZoaRadius = sqrt(oldZoaRadius^2 + 0.25 * massRemoved)
          // radiusIncrease = newZoaRadius - oldZoaRadius
          const currentZoaRadius = this.zoa.getRadius();
          const currentZoaMass = currentZoaRadius * currentZoaRadius;
          const massToAdd = 0.25 * massRemoved;
          const newZoaMass = currentZoaMass + massToAdd;
          const newZoaRadius = Math.sqrt(newZoaMass);
          const radiusIncrease = newZoaRadius - currentZoaRadius;
          
          // Grow the zoa by the calculated radius increase
          if (radiusIncrease > 0) {
            this.zoa.grow(radiusIncrease * 0.5);
          }
        }
      }
      
      // When stenta is small enough (30% size) and grabbed by 2+ hairs, pull it in
      // Check if stenta is grabbed by 2+ hairs and is under the zoa (completely consumed)
      if (!stenta.shouldRemove() && stenta.isSmallEnoughToPull() && this.zoa.isBacteriumGrabbed(stenta) && stenta.isUnderBlob(mainZoaRef)) {
        // Only score once per stenta
        if (!stenta.hasBeenScored) {
          // Stentas are worth more points due to their larger size (15-25 points)
          const originalBodyRadius = (stenta as any).originalBodyRadius;
          const radius = originalBodyRadius;
          const points = Math.round(radius * 0.3); // Scale based on original size
          const clampedPoints = Math.max(15, Math.min(25, points)); // Clamp to 15-25
          this.score += clampedPoints;
          stenta.hasBeenScored = true;
          
          // Grow the zoa more when consuming a stenta (final consumption bonus)
          this.zoa.grow(3.0 * 0.5);
        }
        
        // Disappear instantly when completely under zoa (like worms/germs)
        stenta.startFadeOut();
      }
    }
    
    // Remove faded-out bacteria
    this.germs = this.germs.filter(germ => !germ.shouldRemove());
    this.worms = this.worms.filter(worm => !worm.shouldRemove());
    this.stentas = this.stentas.filter(stenta => !stenta.shouldRemove());
    
    // Check if we should transition to next depth
    this.checkDepthTransition();
  }

  private render(): void {
    // Clear canvas with gradient (darkens based on depth)
    const depthColors = this.getDepthDarkness();
    const gradient = this.ctx.createLinearGradient(
      this.canvas.width, 0,  // Start at upper right
      0, this.canvas.height  // End at lower left
    );
    // Background gradient with dark theme - gets darker as you go deeper
    gradient.addColorStop(0, depthColors.light);  // Lighter at upper right
    gradient.addColorStop(1, depthColors.dark);   // Darker at lower left
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Draw particles in the background (very faint dust)
    for (const particle of this.particles) {
      particle.render(this.ctx);
    }

    // Apply depth-based opacity to all creatures
    const depthOpacity = this.getDepthOpacityMultiplier();
    
    // If transitioning, render transition creatures in the background
    if (this.isTransitioning) {
      this.renderTransitionCreatures(depthOpacity.newCreatures);
    }

    // Separate bacteria into grabbed and not grabbed
    const grabbedGerms: Germ[] = [];
    const notGrabbedGerms: Germ[] = [];
    for (const germ of this.germs) {
      if (this.zoa.isBacteriumGrabbed(germ)) {
        grabbedGerms.push(germ);
      } else {
        notGrabbedGerms.push(germ);
      }
    }
    
    const grabbedWorms: Worm[] = [];
    const notGrabbedWorms: Worm[] = [];
    for (const worm of this.worms) {
      if (this.zoa.isBacteriumGrabbed(worm)) {
        grabbedWorms.push(worm);
      } else {
        notGrabbedWorms.push(worm);
      }
    }
    
    const grabbedStentas: Stenta[] = [];
    const notGrabbedStentas: Stenta[] = [];
    for (const stenta of this.stentas) {
      if (this.zoa.isBacteriumGrabbed(stenta)) {
        grabbedStentas.push(stenta);
      } else {
        notGrabbedStentas.push(stenta);
      }
    }
    
    // Draw grabbed bacteria first (below the zoa) with depth opacity
    const savedAlpha = this.ctx.globalAlpha;
    
    for (const germ of grabbedGerms) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      germ.render(this.ctx);
      this.ctx.restore();
    }
    for (const worm of grabbedWorms) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      worm.render(this.ctx);
      this.ctx.restore();
    }
    for (const stenta of grabbedStentas) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      stenta.render(this.ctx);
      this.ctx.restore();
    }
    
    // Combine all bacteria for zoa rendering (pass actual instances)
    const allBacteriaForRender = [...this.germs, ...this.worms, ...this.stentas];
    
    // Draw zoa with bacterium interaction for hairs
    this.zoa.renderWithBacteria(this.ctx, allBacteriaForRender);
    
    // Draw non-grabbed bacteria on top with depth opacity
    for (const germ of notGrabbedGerms) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      germ.render(this.ctx);
      this.ctx.restore();
    }
    for (const worm of notGrabbedWorms) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      worm.render(this.ctx);
      this.ctx.restore();
    }
    for (const stenta of notGrabbedStentas) {
      this.ctx.save();
      this.ctx.globalAlpha = savedAlpha * depthOpacity.oldCreatures;
      stenta.render(this.ctx);
      this.ctx.restore();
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
    
    // Score is hidden - growth of zoa is the visual indicator of progress
  }

  /**
   * Render transition creatures during depth transition
   */
  private renderTransitionCreatures(depthOpacity: number): void {
    for (const tc of this.transitionCreatures) {
      // Simple fade in from 0 to full opacity based on progress and depth
      // The fadeProgress goes from 0 to 1, multiply by depth opacity
      const fadeAlpha = tc.fadeProgress * depthOpacity;
      
      this.ctx.save();
      this.ctx.globalAlpha = fadeAlpha;
      tc.creature.render(this.ctx);
      this.ctx.restore();
    }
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
    
    // Start ambient music (will handle autoplay restrictions automatically)
    this.startAmbientAudio();
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    // Stop ambient music
    this.stopAmbientAudio();
  }
}

